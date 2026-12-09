export interface AIProviderStatusInfo {
  name: string;
  envVar: string;
  configured: boolean;
  model: string;
}

export function getAIProvidersStatus(): AIProviderStatusInfo[] {
  return [
    {
      name: 'OpenAI',
      envVar: 'OPENAI_API_KEY',
      configured: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0),
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    },
    {
      name: 'Anthropic',
      envVar: 'ANTHROPIC_API_KEY',
      configured: Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 0),
      model: process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-20241022',
    },
    {
      name: 'Google Gemini',
      envVar: 'GEMINI_API_KEY',
      configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
      model: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
    },
    {
      name: 'Groq',
      envVar: 'GROQ_API_KEY',
      configured: Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim().length > 0),
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    },
    {
      name: 'Local Academic Reasoning Engine',
      envVar: 'Built-in Deterministic Engine',
      configured: true,
      model: 'offline-academic-reasoner-v1',
    },
  ];
}
