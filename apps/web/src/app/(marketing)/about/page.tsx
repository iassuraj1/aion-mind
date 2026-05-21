export const metadata = { title: 'About' }

export default function AboutPage() {
  return (
    <div className="container max-w-3xl py-24">
      <h1 className="mb-6 text-4xl font-bold tracking-tight">About Aion Mind</h1>
      <div className="text-muted-foreground space-y-4">
        <p>
          Aion Mind is a premium AI super-app that sits above the world's best AI models — Claude,
          GPT-4, Gemini, Copilot, Llama, and more — and routes your queries to whichever one is best
          suited for the task.
        </p>
        <p>
          We believe the future of AI interaction is not one model, but an intelligent orchestration
          layer that makes every interaction better: faster when speed matters, deeper when depth is
          required, more creative when creativity is the goal.
        </p>
        <p>
          Aion also remembers. Across sessions and across models, it builds a picture of who you are
          and what you care about — so every conversation feels like a continuation, not a cold
          start.
        </p>
      </div>
    </div>
  )
}
