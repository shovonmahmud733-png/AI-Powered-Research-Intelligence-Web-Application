import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth/session';

export async function POST(req: Request) {
  try {
    const { mode, paperId, userArgument } = await req.json();

    if (!paperId || !mode) {
      return NextResponse.json({ error: 'paperId and mode are required' }, { status: 400 });
    }

    const paper = db.getPaperById(paperId);
    if (!paper) {
      return NextResponse.json({ error: 'Paper not found' }, { status: 404 });
    }

    const user = getSessionUser(req);
    if (!db.isProjectAccessible(paper.projectId, user?.id)) {
      return NextResponse.json(
        { error: 'Forbidden: Access denied to run inquiry tools on this paper' },
        { status: 403 }
      );
    }

    const analysis = db.getAnalysisByPaper(paperId);
    const chunks = db.getChunksByPaper(paperId);
    const cleanTitle = paper.title.replace(/^\[DEMO.*?\]\s*/i, '').trim();

    if (mode === 'challenge') {
      const limitations = analysis?.limitations?.length
        ? analysis.limitations
        : ['Generalizability beyond the reported experimental dataset has not been independently validated.'];
      const dataset = analysis?.dataset || 'the reported study corpus';
      const model = analysis?.model || 'the proposed methodology';

      const limitationPoints = limitations
        .slice(0, 3)
        .map((lim, idx) => `${idx + 1}. **Extracted Study Constraint**: ${lim}`)
        .join('\n');

      const counterpoint = `### Critical Counter-Perspective (Grounded in Extracted Paper Metadata)
*Source: Deterministic local critique based on "${cleanTitle}" (${paper.publicationYear}).*

While your hypothesis asserts: *"${userArgument || 'the proposed approach is broadly generalizable'}"*, examine these paper-specific boundaries:

${limitationPoints}

**Methodological Stress-Test Questions:**
- Does **${model}** maintain performance if evaluated outside **${dataset}**?
- Are baseline comparisons controlled for identical preprocessing, hyperparameter tuning budgets, and train/test splits?
- Which confounding variables in the indexed text (${chunks.length} searchable chunks) could explain the observed variance?`;

      return NextResponse.json({
        mode,
        paperTitle: paper.title,
        sourceType: 'deterministic_local_analysis',
        output: counterpoint,
      });
    }

    if (mode === 'quiz') {
      const problem =
        analysis?.researchProblem ||
        (paper.abstract ? paper.abstract.slice(0, 140) : 'Evaluating empirical methodology reported in the paper');
      const primaryMetric = analysis?.evaluationMetrics?.[0] || 'Primary evaluation metric reported in the Results section';
      const primaryLimitation =
        analysis?.limitations?.[0] || 'Domain and dataset generalization constraints noted by the authors';
      const primaryModel = analysis?.model || 'Primary model architecture examined in the paper';

      const quiz = [
        {
          question: `What core research problem or focus is examined in "${cleanTitle}"?`,
          options: [
            problem.length > 120 ? problem.slice(0, 117) + '...' : problem,
            'Unrelated hardware circuit synthesis for aerospace telemetry',
            'Purely theoretical algebraic topology without empirical evaluation',
            'Manual print typesetting standards for archival manuscripts',
          ],
          correctIndex: 0,
          explanation: `Derived from the paper's structured problem statement / abstract: ${problem}`,
        },
        {
          question: `Which model or methodological approach is highlighted in the paper's extracted analysis?`,
          options: [
            'Random uniform guessing without training',
            primaryModel,
            'Manual rule lookup with zero statistical validation',
            'No model or method was specified',
          ],
          correctIndex: 1,
          explanation: `Extracted from the Methodology analysis of "${cleanTitle}": ${primaryModel}.`,
        },
        {
          question: `Which evaluation metric or limitation is explicitly associated with this study?`,
          options: [
            `${primaryMetric} — with limitation: ${primaryLimitation.slice(0, 95)}`,
            'Zero limitations and universal zero-shot accuracy across all domains',
            'Unverified synthetic score with no baseline comparison',
            'No empirical metrics or constraints exist in the text',
          ],
          correctIndex: 0,
          explanation: `Grounded in extracted evaluation metrics (${primaryMetric}) and stated limitations (${primaryLimitation}).`,
        },
      ];

      return NextResponse.json({
        mode,
        paperTitle: paper.title,
        sourceType: 'deterministic_local_analysis',
        quiz,
      });
    }

    if (mode === 'explain_methodology') {
      const steps = analysis?.preprocessing?.length ? analysis.preprocessing : ['Document text/data preparation'];
      const model = analysis?.model || 'Not explicitly extracted — inspect the Methodology section of the PDF';
      const dataset = analysis?.dataset || 'Not explicitly extracted';
      const datasetSize = analysis?.datasetSize || 'Not specified';
      const setup = analysis?.trainingSetup || 'Review Experimental Setup section for exact training configuration.';
      const metrics = analysis?.evaluationMetrics?.length
        ? analysis.evaluationMetrics.join(', ')
        : 'Not explicitly extracted';

      const methodologyWalkthrough = `### Methodology Walkthrough: ${cleanTitle}
*Generated deterministically from extracted paper metadata (${chunks.length} indexed chunks).*

1. **Dataset & Corpus Scope**
   - **Dataset**: ${dataset}
   - **Scale / Sample Size**: ${datasetSize}

2. **Preprocessing & Feature Preparation**
${steps.map((s) => `   - ${s}`).join('\n')}

3. **Model Architecture & Experimental Setup**
   - **Architecture**: ${model}
   - **Configuration**: ${setup}

4. **Evaluation Protocol**
   - **Reported Metrics**: ${metrics}`;

      return NextResponse.json({
        mode,
        paperTitle: paper.title,
        sourceType: 'deterministic_local_analysis',
        output: methodologyWalkthrough,
      });
    }

    return NextResponse.json({ error: 'Unrecognized human tool mode' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
