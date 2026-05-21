import Link from 'next/link'

export function Footer() {
  return (
    <footer className="border-border/40 border-t py-8">
      <div className="text-muted-foreground container flex flex-col items-center justify-between gap-4 text-sm md:flex-row">
        <p>© {new Date().getFullYear()} Aion Mind. All rights reserved.</p>
        <nav className="flex gap-6">
          <Link href="/pricing" className="hover:text-foreground transition-colors">
            Pricing
          </Link>
          <Link href="/about" className="hover:text-foreground transition-colors">
            About
          </Link>
        </nav>
      </div>
    </footer>
  )
}
