"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const taskOptions = [
  {
    id: "concept-check",
    prompt:
      "Concept Check: After reviewing today's material, which idea still feels unclear? Summarize what you understand and what you'd like clarified.",
  },
  {
    id: "study-strategy",
    prompt:
      "Study Strategy: With an assessment coming up, outline how you plan to prepare and identify where you could use guidance or additional resources.",
  },
  {
    id: "project-planning",
    prompt:
      "Project Planning: Your team needs a plan for the next milestone. Describe your role, the immediate next steps, and questions about staying on track.",
  },
  {
    id: "lab-troubleshooting",
    prompt:
      "Lab Troubleshooting: You hit an unexpected result while working through a lab or problem set. Explain what you tried, what you observed, and where you need help.",
  },
  {
    id: "real-world-connection",
    prompt:
      "Real-World Connection: Link a course concept to a real-world application or internship scenario and ask for feedback on your approach.",
  },
  {
    id: "peer-support",
    prompt:
      "Peer Support: A classmate asked for advice. Draft the guidance you would share and note any areas where you're unsure.",
  },
  {
    id: "self-reflection",
    prompt:
      "Self-Reflection: Highlight a recent learning win and a challenge you're still working through. Ask for suggestions on your next move.",
  },
  {
    id: "resource-request",
    prompt:
      "Resource Request: You're building a toolkit for this course. Share what's been useful so far and request specific materials, practice problems, or campus supports that could help.",
  },
] as const;

type TaskOption = (typeof taskOptions)[number];

type ConversationMessage = {
  id: string;
  role: "user" | "agent";
  content: string;
  pending?: boolean;
};

const TYPE_SPEED_MS = 45;
const CHAT_BG_OPACITY = 0.12;
const HUMAN_PRIMARY_COLOR = "#FFA200";
const BOT_PRIMARY_COLOR = "#00C7FF";
const HUMAN_BACKGROUND_COLOR = `rgba(255, 162, 0, ${CHAT_BG_OPACITY})`;
const BOT_BACKGROUND_COLOR = `rgba(0, 199, 255, ${CHAT_BG_OPACITY})`;

const roleStyles: Record<
  ConversationMessage["role"],
  {
    borderClass: string;
    textClass: string;
    labelClass: string;
    spinnerClass: string;
    backgroundColor: string;
    borderColor: string;
    textColor: string;
    labelColor: string;
  }
> = {
  user: {
    borderClass: "border-human",
    textClass: "text-human",
    labelClass: "text-human/80",
    spinnerClass: "border-human/70",
    backgroundColor: HUMAN_BACKGROUND_COLOR,
    borderColor: HUMAN_PRIMARY_COLOR,
    textColor: HUMAN_PRIMARY_COLOR,
    labelColor: `rgba(255, 162, 0, 0.8)`,
  },
  agent: {
    borderClass: "border-bot",
    textClass: "text-bot",
    labelClass: "text-bot/80",
    spinnerClass: "border-bot/70",
    backgroundColor: BOT_BACKGROUND_COLOR,
    borderColor: BOT_PRIMARY_COLOR,
    textColor: BOT_PRIMARY_COLOR,
    labelColor: `rgba(0, 199, 255, 0.8)`,
  },
};

type OpenAIMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

const defaultStudentPersona = `You are Alex, an inquisitive undergraduate juggling lab courses and seminars. You speak in a friendly tone, reference concrete observations, and ask follow-up questions when something is unclear.`;

const defaultAgentPersona = `You are Nova, the course assistant bot. You offer practical academic coaching, surface relevant resources, and invite the student to consider next steps.`;

const defaultSystemPrompt = `You are facilitating a structured academic coaching dialogue. Ground suggestions in the student's context, probe for specifics, and avoid generic praise. Encourage the student to explain why each insight matters for their goals.`;

const seedConversation: ConversationMessage[] = [];

export default function FeedbackPageV3() {
  const [selectedTaskId, setSelectedTaskId] = useState<TaskOption["id"]>(
    taskOptions[0]?.id ?? "concept-check"
  );
  const currentTask = useMemo(
    () => taskOptions.find((task) => task.id === selectedTaskId) ?? taskOptions[0],
    [selectedTaskId]
  );

  const [studentPersona, setStudentPersona] = useState(defaultStudentPersona);
  const [agentPersona, setAgentPersona] = useState(defaultAgentPersona);
  const [systemPrompt, setSystemPrompt] = useState(defaultSystemPrompt);
  const [stepCount, setStepCount] = useState(6);
  const [isRunning, setIsRunning] = useState(false);
  const [activeRole, setActiveRole] = useState<"user" | "agent" | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conversation, setConversation] = useState<ConversationMessage[]>(
    seedConversation
  );
  const [pendingMessage, setPendingMessage] = useState<ConversationMessage | null>(
    null
  );
  const [typingPreview, setTypingPreview] = useState<string>("");
  const [conversationId, setConversationId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const conversationIdRef = useRef<string | null>(null);

  const callAirtable = async <T,>(action: string, data: unknown) => {
    const response = await fetch("/api/airtable", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action, data }),
    });

    const payload = await response.json();
    if (!response.ok) {
      const message =
        typeof payload?.error === "string"
          ? payload.error
          : `Airtable request for action ${action} failed.`;
      throw new Error(message);
    }
    return payload as T;
  };

  const persistMessage = async (
    entry: ConversationMessage,
    order: number,
    context: {
      studentPersona: string;
      systemPrompt: string;
      studentTask: string;
    }
  ) => {
    const currentConversationId = conversationIdRef.current;
    if (!currentConversationId) {
      return;
    }

    try {
      await callAirtable("save_message", {
        conversationId: currentConversationId,
        name: order,
        text: entry.content,
        role: entry.role,
        studentPersona: context.studentPersona,
        llmPrompt: context.systemPrompt,
        studentTask: context.studentTask,
      });
    } catch (error) {
      console.error("Failed to persist message to Airtable", error);
      setErrorMessage((prev) =>
        prev ? prev : "Failed to sync one or more messages to Airtable."
      );
    }
  };

  const callOpenAI = async (
    messages: OpenAIMessage[],
    signal: AbortSignal
  ): Promise<string> => {
    const response = await fetch("/api/openai", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-3.5-turbo",
        temperature: 0.4,
        messages,
      }),
      signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);
      const fallbackMessage =
        errorData?.error ?? "OpenAI API request failed. Check server logs.";
      throw new Error(fallbackMessage);
    }

    const data = await response.json();
    const assistantReply: string | undefined =
      data?.choices?.[0]?.message?.content?.trim();

    if (!assistantReply) {
      throw new Error("Received empty response from the model.");
    }

    return assistantReply;
  };

  const buildStudentMessages = (
    history: ConversationMessage[]
  ): OpenAIMessage[] => {
    const systemContent = [
      "You are role-playing as the student seeking support.",
      `Persona guidance: ${studentPersona}`,
      `Assignment prompt: ${currentTask.prompt}`,
      "Respond only as the student in first-person (I/me) point of view. Do not refer to yourself by name or in the third person. Reply in the persona's style (e.g., rhyme, tone) and respect any requested line breaks or formatting.",
      "Reference concrete details from the scenario or your coursework when possible and keep replies concise but thoughtful.",
    ].join("\n");

    const messages: OpenAIMessage[] = [
      { role: "system", content: systemContent },
    ];

    if (history.length === 0) {
      messages.push({
        role: "user",
        content:
          "Share your initial response to the assignment. Mention one insight or question that stood out and include a concrete detail from your coursework or experience.",
      });
      return messages;
    }

    history.forEach((entry) => {
      if (entry.role === "user") {
        messages.push({ role: "assistant", content: entry.content });
      } else {
        messages.push({ role: "user", content: entry.content });
      }
    });

    messages.push({
      role: "user",
      content:
        "Advance the conversation while staying aligned with the assignment prompt above. Build directly on the dialogue so far, add new detail, and do not repeat earlier lines verbatim.",
    });

    return messages;
  };

  const buildAgentMessages = (
    history: ConversationMessage[]
  ): OpenAIMessage[] => {
    const systemContent = [
      systemPrompt,
      `Assistant persona: ${agentPersona}`,
      `Keep the dialogue anchored on the assignment: ${currentTask.prompt}`,
      "Ask for specific examples or data points, and push for clear reasoning.",
      "Acknowledge prior answers and vary your follow-up questions; do not simply repeat the same request if it was already made. Offer a new angle or next step if the student repeats themselves.",
    ].join("\n\n");

    const messages: OpenAIMessage[] = [
      { role: "system", content: systemContent },
    ];

    history.forEach((entry) => {
      if (entry.role === "user") {
        messages.push({ role: "user", content: entry.content });
      } else {
        messages.push({ role: "assistant", content: entry.content });
      }
    });

    return messages;
  };

  const handleStart = async () => {
    if (isRunning) return;

    setIsRunning(true);
    setActiveRole(null);
    setErrorMessage(null);
    setStatusMessage("Preparing conversation...");
    setConversation([]);
    setConversationId(null);
    conversationIdRef.current = null;

    setActiveRole("user");
    setPendingMessage({
      id: "pending-init",
      role: "user",
      content: "",
      pending: true,
    });

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const conversationResponse = await callAirtable<{
        conversation: { id: string };
      }>("create_conversation", {
        name: `Feedback simulation – ${new Date().toLocaleString()}`,
      });

      const newConversationId = conversationResponse.conversation?.id;
      if (!newConversationId) {
        throw new Error("Conversation ID missing from Airtable response.");
      }

      setConversationId(newConversationId);
      conversationIdRef.current = newConversationId;

      let workingConversation: ConversationMessage[] = [];

      for (let round = 0; round < stepCount; round += 1) {
        if (controller.signal.aborted) {
          break;
        }

        setActiveRole("user");
        setStatusMessage(
          `Generating student reply (${round + 1}/${stepCount})...`
        );
        setPendingMessage({
          id: `pending-user-${round}`,
          role: "user",
          content: "",
          pending: true,
        });

        setTypingPreview("");
        const studentMessages = buildStudentMessages(workingConversation);
        const studentReply = await callOpenAI(studentMessages, controller.signal);

        const trimmedStudentReply = studentReply.trim();
        const studentEntry: ConversationMessage = {
          id: `user-${Date.now()}-${round}`,
          role: "user",
          content: trimmedStudentReply,
        };

        const studentOrder = workingConversation.length + 1;
        await persistMessage(studentEntry, studentOrder, {
          studentPersona,
          systemPrompt,
          studentTask: currentTask.prompt,
        });

        workingConversation = [...workingConversation, studentEntry];
        setConversation((prev) => [...prev, studentEntry]);
        setPendingMessage(null);
        setTypingPreview("");

        if (controller.signal.aborted) {
          break;
        }

        setActiveRole("agent");
        setStatusMessage(
          `Generating assistant reply (${round + 1}/${stepCount})...`
        );
        setPendingMessage({
          id: `pending-agent-${round}`,
          role: "agent",
          content: "",
          pending: true,
        });

        setTypingPreview("");
        const agentMessages = buildAgentMessages(workingConversation);
        const agentReply = await callOpenAI(agentMessages, controller.signal);

        const trimmedAgentReply = agentReply.trim();
        const agentEntry: ConversationMessage = {
          id: `agent-${Date.now()}-${round}`,
          role: "agent",
          content: trimmedAgentReply,
        };

        const agentOrder = workingConversation.length + 1;
        await persistMessage(agentEntry, agentOrder, {
          studentPersona,
          systemPrompt,
          studentTask: currentTask.prompt,
        });

        workingConversation = [...workingConversation, agentEntry];
        setConversation((prev) => [...prev, agentEntry]);
        setPendingMessage(null);
        setTypingPreview("");
      }

      if (!controller.signal.aborted) {
        setStatusMessage("Simulation complete.");
      } else {
        setStatusMessage("Simulation aborted.");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setStatusMessage("Simulation aborted.");
      } else {
        const message =
          error instanceof Error ? error.message : "Unexpected error occurred.";
        setErrorMessage(message);
        setStatusMessage("Simulation failed. See error details below.");
      }
    } finally {
      setActiveRole(null);
      setIsRunning(false);
      abortControllerRef.current = null;
    }
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (isRunning) {
      setStatusMessage("Simulation aborted by user.");
    }
    setIsRunning(false);
    setActiveRole(null);
    setPendingMessage(null);
    setTypingPreview("");
  };

  const handleStepsChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = Number.parseInt(event.target.value, 10);
    setStepCount(Number.isNaN(value) ? 1 : Math.max(1, value));
  };

  const pendingPalette = pendingMessage
    ? roleStyles[pendingMessage.role]
    : null;

  useEffect(() => {
    if (!pendingMessage) {
      setTypingPreview("");
      return;
    }

    const fullText =
      pendingMessage.role === "user"
        ? "Student is composing a reply..."
        : "Assistant is crafting a response...";

    let index = 0;
    setTypingPreview("");

    const intervalId = window.setInterval(() => {
      index += 1;
      setTypingPreview(fullText.slice(0, index));

      if (index >= fullText.length) {
        window.clearInterval(intervalId);
      }
    }, TYPE_SPEED_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [pendingMessage]);

  return (
    <div className="flex min-h-screen flex-col gap-8 bg-background px-6 py-10 text-foreground md:px-10">
      <header className="max-w-5xl">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          Feedback simulator v3
        </h1>
        <p className="mt-2 text-base text-muted-foreground">
          Explore high-contrast human/bot color tokens while running the
          structured coaching dialogue.
        </p>
      </header>

      <div className="grid w-full max-w-6xl gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <section className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Student prompt</CardTitle>
              <CardDescription>
                Select the question the student is answering in this simulation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Label htmlFor="review-task">Review task</Label>
              <select
                id="review-task"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={selectedTaskId}
                onChange={(event) => setSelectedTaskId(event.target.value as TaskOption["id"])}
              >
                {taskOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.prompt}
                  </option>
                ))}
              </select>
              <Textarea value={currentTask.prompt} readOnly rows={6} />
            </CardContent>
          </Card>

          <Card
            className={cn(roleStyles.user.borderClass)}
            style={{
              backgroundColor: roleStyles.user.backgroundColor,
              borderColor: roleStyles.user.borderColor,
            }}
          >
            <CardHeader>
              <CardTitle
                className={roleStyles.user.textClass}
                style={{ color: roleStyles.user.textColor }}
              >
                Student persona
              </CardTitle>
              <CardDescription
                className={roleStyles.user.labelClass}
                style={{ color: roleStyles.user.labelColor }}
              >
                Seed details about the student’s voice, goals, and priorities.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Label htmlFor="student-persona">Persona narrative</Label>
              <Textarea
                id="student-persona"
                value={studentPersona}
                onChange={(event) => setStudentPersona(event.target.value)}
                rows={6}
              />
            </CardContent>
          </Card>

          <Card
            className={cn(roleStyles.agent.borderClass)}
            style={{
              backgroundColor: roleStyles.agent.backgroundColor,
              borderColor: roleStyles.agent.borderColor,
            }}
          >
            <CardHeader>
              <CardTitle
                className={roleStyles.agent.textClass}
                style={{ color: roleStyles.agent.textColor }}
              >
                Agent persona
              </CardTitle>
              <CardDescription
                className={roleStyles.agent.labelClass}
                style={{ color: roleStyles.agent.labelColor }}
              >
                Provide assistant context and the system prompt for `/api/openai`.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Label htmlFor="agent-persona">Assistant description</Label>
              <Textarea
                id="agent-persona"
                value={agentPersona}
                onChange={(event) => setAgentPersona(event.target.value)}
                rows={6}
              />
              <Label htmlFor="system-prompt">System prompt</Label>
              <Textarea
                id="system-prompt"
                value={systemPrompt}
                onChange={(event) => setSystemPrompt(event.target.value)}
                rows={4}
              />
            </CardContent>
          </Card>
        </section>

        <section className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Simulation controls</CardTitle>
              <CardDescription>
                Decide how many back-and-forth steps to generate and when to run it.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="flex w-full flex-col gap-2">
                  <Label htmlFor="dialogue-steps">Dialogue steps</Label>
                  <Input
                    id="dialogue-steps"
                    type="number"
                    min={1}
                    value={stepCount}
                    onChange={handleStepsChange}
                    className="sm:max-w-[160px]"
                  />
                  <p className="text-xs text-muted-foreground">
                    Default configuration is ready to run; adjust fields above as needed.
                  </p>
                  {activeRole && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                      {activeRole === "user"
                        ? "Generating student reply..."
                        : "Generating assistant reply..."}
                    </div>
                  )}
                  {statusMessage && (
                    <p className="text-xs text-muted-foreground">{statusMessage}</p>
                  )}
                  {errorMessage && (
                    <p className="text-xs text-destructive">{errorMessage}</p>
                  )}
                </div>
                <div className="flex gap-3">
                  <Button type="button" onClick={handleStart} disabled={isRunning}>
                    Start
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleStop}
                    disabled={!isRunning}
                  >
                    Stop
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="h-full">
            <CardHeader>
              <CardTitle>Dialogue preview</CardTitle>
              <CardDescription>
                Generated exchanges will appear here as the simulation progresses.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-4">
                {conversation.map((message) => {
                  const palette = roleStyles[message.role];
                  return (
                    <div
                      key={message.id}
                      className={cn(
                        "flex",
                        message.role === "user" ? "justify-end" : "justify-start"
                      )}
                    >
                      <div
                        className={cn(
                          "max-w-md rounded-2xl border px-4 py-3 text-sm leading-6 shadow-sm",
                          palette.borderClass,
                          palette.textClass
                        )}
                        style={{
                          backgroundColor: palette.backgroundColor,
                          borderColor: palette.borderColor,
                          color: palette.textColor,
                        }}
                      >
                        <p
                          className={cn("font-medium capitalize", palette.labelClass)}
                          style={{ color: palette.labelColor }}
                        >
                          {message.role}
                        </p>
                        <p className="whitespace-pre-wrap">{message.content}</p>
                      </div>
                    </div>
                  );
                })}
                {pendingMessage && pendingPalette && (
                  <div
                    key={pendingMessage.id}
                    className={cn(
                      "flex",
                      pendingMessage.role === "user"
                        ? "justify-end"
                        : "justify-start"
                    )}
                    >
                    <div
                      className={cn(
                        "max-w-md rounded-2xl border px-4 py-3 text-sm leading-6 shadow-sm",
                        pendingPalette.borderClass,
                        pendingPalette.textClass
                      )}
                      style={{
                        backgroundColor: pendingPalette.backgroundColor,
                        borderColor: pendingPalette.borderColor,
                        color: pendingPalette.textColor,
                      }}
                    >
                        <p
                          className={cn(
                            "font-medium capitalize",
                            pendingPalette.labelClass
                          )}
                          style={{ color: pendingPalette.labelColor }}
                        >
                          {pendingMessage.role}
                        </p>
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className={cn(
                            "inline-flex h-4 w-4 animate-spin rounded-full border-2 border-t-transparent",
                            pendingPalette.spinnerClass
                          )}
                          style={{
                            borderColor: pendingPalette.borderColor,
                            borderTopColor: "transparent",
                          }}
                        />
                        <span>
                          {typingPreview ||
                            (pendingMessage.role === "user"
                              ? "Student is thinking..."
                              : "Assistant is thinking...")}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
