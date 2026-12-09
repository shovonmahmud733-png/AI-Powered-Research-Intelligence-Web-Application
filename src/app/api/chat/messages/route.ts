import { NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { researchChatEngine } from '../../../../lib/ai/chatEngine';
import { getSessionUser } from '../../../../lib/auth/session';
import { ChatMessage } from '../../../../lib/db/types';
import { checkRateLimit } from '../../../../lib/security/rateLimit';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get('sessionId');
  if (!sessionId) {
    return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
  }

  const session = db.getChatSessionById(sessionId);
  if (session) {
    const user = getSessionUser(req);
    if (!db.isProjectAccessible(session.projectId, user?.id)) {
      return NextResponse.json(
        { error: 'Forbidden: Access denied to messages in this session' },
        { status: 403 }
      );
    }
  }

  const messages = db.getChatMessages(sessionId);
  return NextResponse.json({ messages });
}

export async function POST(req: Request) {
  const aiStart = Date.now();
  let activeUserId: string | undefined;
  let activeProjectId: string | undefined;
  try {
    const rate = checkRateLimit(req, {
      keyPrefix: 'ai_chat_messages',
      windowMs: 60 * 1000,
      maxRequests: 40,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `AI request rate limit exceeded. Please wait ${rate.retryAfterSeconds} seconds.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const user = getSessionUser(req);
    activeUserId = user?.id;
    const body = await req.json();
    const {
      sessionId,
      projectId,
      content,
      scope = 'project',
      paperId,
      searchAcrossLibrary = false,
      stream = false,
      clientPapers,
      clientChunks,
      history: clientHistory,
      aiAssistanceEnabled = true,
    } = body;
    activeProjectId = projectId;

    // Input length validation
    if (typeof content === 'string' && content.length > 10000) {
      return NextResponse.json(
        { error: 'Message content exceeds the maximum allowed limit of 10,000 characters.' },
        { status: 400 }
      );
    }

    // Phase 3 & 6: Preserve AI OFF mode behavior
    if (aiAssistanceEnabled === false) {
      return NextResponse.json(
        { error: 'AI assistance is currently disabled (AI OFF mode). Enable AI assistance to generate responses.' },
        { status: 400 }
      );
    }

    if (!sessionId || !projectId || !content) {
      return NextResponse.json(
        { error: 'sessionId, projectId, and content are required' },
        { status: 400 }
      );
    }

    if (!db.isProjectAccessible(projectId, user?.id)) {
      return NextResponse.json(
        { error: 'Forbidden: Access denied to conversations in this project' },
        { status: 403 }
      );
    }

    // Synchronize clientPapers into db if not present in this serverless container
    if (clientPapers && Array.isArray(clientPapers)) {
      for (const p of clientPapers) {
        if (!db.getPaperById(p.id)) {
          db.createPaper(p);
        }
      }
    }

    // Synchronize clientChunks into db if not present in this serverless container
    if (clientChunks && Array.isArray(clientChunks) && clientChunks.length > 0) {
      const existingChunkIds = new Set(db.getChunksByProject(projectId).map((c) => c.id));
      const chunksToAdd = clientChunks
        .filter((c: any) => !existingChunkIds.has(c.id))
        .map((c: any) => ({
          ...c,
          user_id: c.user_id || c.userId || user?.id || 'usr_default',
          userId: c.userId || c.user_id || user?.id || 'usr_default',
          project_id: c.project_id || c.projectId || projectId,
          projectId: c.projectId || c.project_id || projectId,
          document_id: c.document_id || c.documentId || `doc-${c.paperId || c.paper_id}`,
          documentId: c.documentId || c.document_id || `doc-${c.paperId || c.paper_id}`,
          page_number: c.page_number || c.pageNumber || 1,
          pageNumber: c.pageNumber || c.page_number || 1,
          section: c.section || c.sectionName || 'Document Section',
          sectionName: c.sectionName || c.section || 'Document Section',
        }));
      if (chunksToAdd.length > 0) {
        db.addChunks(chunksToAdd);
      }
    }

    // 1. Record User Message
    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      sessionId,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };
    db.addChatMessage(userMessage);

    // 2. Fetch history (combining serverless in-memory db with client history if provided)
    const dbHistory = db.getChatMessages(sessionId);
    const history =
      clientHistory && Array.isArray(clientHistory) && clientHistory.length > 0
        ? clientHistory.filter((m: any) => m && m.content && m.content.trim())
        : dbHistory;

    // 3. Generate Evidence-Grounded AI Response with Strict Isolation
    const result = await researchChatEngine.generateResponse({
      sessionId,
      projectId,
      userId: user?.id,
      scope,
      paperId,
      searchAcrossLibrary,
      userMessage: content,
      history,
      clientPapers,
      clientChunks,
    });

    // 4. Record Assistant Message
    const assistantMessage: ChatMessage = {
      id: `msg-${Date.now() + 10}-${Math.random().toString(36).substring(2, 5)}`,
      sessionId,
      role: 'assistant',
      content: result.content,
      sources: result.sources,
      interpretationNotes: result.interpretationNotes,
      unverifiedWarnings: result.unverifiedWarnings,
      groundingStatus: result.groundingStatus,
      reasonCode: result.reasonCode,
      createdAt: new Date().toISOString(),
    };
    db.addChatMessage(assistantMessage);

    // 5. Persist thread state: scope, paperId, searchAcrossLibrary
    // This ensures Single Paper mode persists across all messages in the thread
    const session = db.getChatSessionById(sessionId);
    const sessionUpdates: Record<string, any> = {};

    // Always persist the scope and paperId the user explicitly selected
    if (scope) sessionUpdates.scope = scope;
    if (scope === 'paper' && paperId) {
      sessionUpdates.paperId = paperId;
      // Find paper title for display
      const allPapers = [...db.getPapers(projectId), ...(clientPapers || [])];
      const targetPaper = allPapers.find((p: any) => p.id === paperId) || db.getPaperById(paperId);
      if (targetPaper) sessionUpdates.paperTitle = targetPaper.title;
    }
    if (searchAcrossLibrary !== undefined) {
      sessionUpdates.searchAcrossLibrary = searchAcrossLibrary;
    }

    // Auto-title: if session title is default and this is first user message
    if (session && (session.title === 'New Research Conversation' || !session.title)) {
      sessionUpdates.title = content.substring(0, 36) + (content.length > 36 ? '...' : '');
    }

    if (Object.keys(sessionUpdates).length > 0) {
      db.updateChatSession(sessionId, sessionUpdates);
    }

    // Log real AI telemetry and user activity
    db.logAIRequest({
      userId: user?.id,
      projectId,
      provider: result.modelUsed?.includes('offline') ? 'Local Academic Reasoning Engine' : 'External LLM Provider',
      model: result.modelUsed || 'offline-academic-reasoner-v1',
      task: 'rag_chat',
      status: 'success',
      latencyMs: Date.now() - aiStart,
    });

    if (user?.id) {
      db.logActivity({
        userId: user.id,
        projectId,
        type: 'ai_conversation',
        title: `AI Copilot (${scope === 'paper' ? 'Single Paper' : 'Project'})`,
        details: String(content).substring(0, 140),
      });
    }

    return NextResponse.json({
      userMessage,
      assistantMessage,
      modelUsed: result.modelUsed,
      reasonCode: result.reasonCode,
      groundingStatus: result.groundingStatus,
      diagnosticTrace: result.diagnosticTrace,
    });
  } catch (err: any) {
    console.error('Chat message processing error:', err);
    db.logAIRequest({
      userId: activeUserId,
      projectId: activeProjectId,
      provider: 'ResearchChatEngine',
      model: 'unknown',
      task: 'rag_chat',
      status: 'error',
      errorMessage: err?.message || 'Chat generation failed',
      latencyMs: Date.now() - aiStart,
    });
    db.logSystemError({
      category: 'ai_error',
      endpoint: '/api/chat/messages',
      message: err?.message || 'Chat generation failed',
      userId: activeUserId,
    });
    return NextResponse.json({ error: err.message || 'Chat generation failed' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get('sessionId');
  if (!sessionId) {
    return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
  }

  const session = db.getChatSessionById(sessionId);
  if (session) {
    const user = getSessionUser(req);
    if (!db.isProjectAccessible(session.projectId, user?.id)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to clear messages in this session' },
        { status: 403 }
      );
    }
  }

  const success = db.clearChatMessages(sessionId);
  return NextResponse.json({ success });
}
