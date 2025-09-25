# llm-testing-rig Agent Notes

This repository houses a Next.js based testing rig for orchestrating and reviewing live LLM conversations. The goal is to simulate structured back-and-forths between a student persona and an assisting agent while persisting the dialogue to Airtable for evaluation.

## Current State
- **Frontend simulator**: `src/app/feedback/page.tsx` renders a configurable playground. Users pick a generic academic support scenario, tune student and assistant personas, and launch a multi-round exchange. The UI handles long-running runs, shows pending states, and surfaces errors.
- **OpenAI bridge**: `src/app/api/openai/route.ts` (from the starter template) brokers calls to the model. The simulator uses this endpoint to alternate between student and agent responses.
- **Airtable integration**: `src/app/api/airtable/route.ts` supports creating conversations, saving single or batched messages, and fetching history. Field names now match a lowercase/underscore schema (`name`, `text`, `student_persona`, etc.) to align with the updated base. Retrieval tolerates legacy column names during the transition.
- **Context docs**: `_context/client/*` captures client-side guidance. Prompts and task copy are now anonymized so they apply to any course.

## What Works End-to-End
1. Launching the feedback simulator and running a multi-step dialog between the student and assistant personas.
2. Persisting each turn to Airtable with the new column names, including persona metadata and the selected task prompt.
3. Pulling conversation history back from Airtable for review (sorting on `created_at`).

## Open Questions / Next Opportunities
- Confirm whether additional Airtable tables need the new field naming convention.
- Decide how we want to package or expose evaluation tooling (`Evaluations` view in Airtable suggests future expansion).
- Flesh out automated tests or storybook scenarios so contributors can verify UI and API changes locally.

Ping the maintainer if you need API credentials; they live in the `.env.local` file which is not committed. Otherwise, the simulator is ready for new agents to extend.
