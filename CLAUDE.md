# mk-llm-testing-rig - Claude Configuration

## Project Overview
Next.js 15 application with React 19, TypeScript, and Tailwind CSS. Includes API routes for OpenAI and Airtable integration, with a feedback system.

## Tech Stack
- **Framework**: Next.js 15 (App Router)
- **UI**: React 19, Tailwind CSS v4, Radix UI components
- **APIs**: OpenAI API, Airtable integration
- **Development**: TypeScript, ESLint, Turbopack

## Project Structure
```
src/
├── app/
│   ├── api/          # API routes (OpenAI, Airtable)
│   ├── feedback/     # Feedback page
│   ├── layout.tsx    # Root layout
│   └── page.tsx      # Home page
├── components/
│   └── ui/           # Reusable UI components (Radix-based)
└── lib/
    └── utils.ts      # Utility functions
```

## Build Commands
- **Dev**: `pnpm dev` (uses Turbopack)
- **Build**: `pnpm build` (uses Turbopack)
- **Lint**: `pnpm lint`

## Multi-Agent Constraints

⚠️ **IMPORTANT**: Multiple agents may be working on this project simultaneously.

### Work Isolation Rules
1. **Always ask the user which folder/area to work in** before making changes
2. **Constrain your modifications** to the specific folder/component assigned to you
3. **Avoid cross-cutting changes** that might affect other agents' work
4. **Check git status** before starting to see what files are already being modified

### Safe Areas for Independent Work
- `src/app/api/` - Individual API routes
- `src/components/ui/` - Individual UI components
- `src/app/[specific-page]/` - Individual pages
- Individual files when explicitly assigned

### Coordination Required For
- `src/app/layout.tsx` - Global layout changes
- `src/app/globals.css` - Global styles
- `package.json` - Dependency changes
- `tailwind.config.ts` - Global style configuration
- Root configuration files

### Best Practices
- **Commit frequently** with descriptive messages
- **Pull latest changes** before starting work
- **Use feature branches** if working on larger features
- **Communicate with user** about potential conflicts

## Environment
- Node modules managed with pnpm
- TypeScript strict mode enabled
- ESLint configured for Next.js
- Environment variables in `.env.local`