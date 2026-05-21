// Mock streaming responses for development (no API keys needed)
// Replace with real lib/ai/index.ts calls in Phase 1.2

const MOCK_RESPONSES = [
  `Hello! I'm Aion Mind — your AI super-app that routes every request to the best model for the task.

I can help you with:
• **Reasoning** — complex analysis, math, logic (Claude Opus)
• **Writing** — creative content, essays, storytelling (Claude Sonnet)
• **Coding** — generation, debugging, review (Claude Sonnet)
• **Research** — long-context analysis with citations (Gemini Pro)
• **Productivity** — planning, drafting, and web-grounded help (Copilot)
• **Fast answers** — quick questions, summaries (Llama 3 via Groq)

Once you add your API keys, I'll automatically route each message to the model best suited for it. What would you like to explore?`,

  `That's a great question! Here's what I can tell you:

In **auto mode**, I analyze your intent and select from:
- Claude Opus 4.7 for deep reasoning tasks
- Claude Sonnet 4.6 for writing and coding
- Gemini 2.0 Pro for long-context research
- Microsoft Copilot for productivity workflows
- Llama 3.3 70B for fast, lightweight responses

Each choice is optimized for both quality and cost. You'll always see which model handled your request and why.`,

  `I understand. Let me think through this carefully.

The key insight here is that different tasks require fundamentally different model capabilities. A creative writing task benefits from high temperature and strong language models, while a coding task needs precise, low-temperature output with deep technical knowledge.

Aion Mind handles this routing automatically — you focus on your task, I handle the model selection.`,
]

let responseIndex = 0

export async function* mockStream(userMessage: string): AsyncGenerator<string> {
  const response = MOCK_RESPONSES[responseIndex % MOCK_RESPONSES.length] ?? MOCK_RESPONSES[0]!
  responseIndex++

  const words = response.split(' ')
  for (const word of words) {
    yield word + ' '
    await new Promise((r) => setTimeout(r, 40))
  }
}
