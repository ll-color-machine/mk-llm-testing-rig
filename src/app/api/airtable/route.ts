import { NextRequest, NextResponse } from 'next/server'
import Airtable from 'airtable'

// Initialize Airtable
const base = new Airtable({
  apiKey: process.env.AIRTABLE_API_TOKEN,
}).base(process.env.AIRTABLE_BASE_ID!)

// TypeScript interfaces
interface CreateConversationPayload {
  name?: string
}

interface SaveMessagePayload {
  conversationId: string
  name?: string | number
  text: string
  role: 'user' | 'agent'
  studentPersona?: string
  llmPrompt?: string
  studentTask?: string
}

export async function POST(request: NextRequest) {
  try {
    const { action, data } = await request.json()

    if (!process.env.AIRTABLE_API_TOKEN || !process.env.AIRTABLE_BASE_ID) {
      return NextResponse.json(
        { error: 'Airtable credentials not configured' },
        { status: 500 }
      )
    }

    switch (action) {
      case 'create_conversation':
        return await createConversation(data)

      case 'save_message':
        return await saveMessage(data)

      case 'save_messages':
        return await saveMessages(data)

      case 'get_conversation':
        return await getConversation(data.conversation_id)

      default:
        return NextResponse.json(
          { error: 'Invalid action. Use: create_conversation, save_message, save_messages, or get_conversation' },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error('Airtable API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

async function createConversation(data: CreateConversationPayload) {
  try {
    const name = data?.name || `Conversation ${new Date().toLocaleString()}`

    const records = await base('Conversations').create([
      {
        fields: {
          name,
        }
      }
    ])

    return NextResponse.json({
      success: true,
      conversation: {
        id: records[0].id,
        ...records[0].fields
      }
    })
  } catch (error) {
    console.error('Error creating conversation:', error)
    return NextResponse.json(
      { error: 'Failed to create conversation' },
      { status: 500 }
    )
  }
}

async function saveMessage(data: SaveMessagePayload) {
  try {
    if (!data.text || !data.role || !data.conversationId) {
      return NextResponse.json(
        { error: 'Missing required fields: text, role, conversationId' },
        { status: 400 }
      )
    }

    const records = await base('Messages').create([
      {
        fields: {
          name: data.name?.toString(),
          text: data.text,
          role: data.role,
          student_persona: data.studentPersona,
          llm_prompt: data.llmPrompt,
          student_task: data.studentTask,
          _conversation: [data.conversationId],
        },
      },
    ])

    return NextResponse.json({
      success: true,
      message: {
        id: records[0].id,
        ...records[0].fields
      }
    })
  } catch (error) {
    console.error('Error saving message:', error)
    return NextResponse.json(
      { error: 'Failed to save message' },
      { status: 500 }
    )
  }
}

async function saveMessages(data: { conversationId: string; messages: Omit<SaveMessagePayload, 'conversationId'>[] }) {
  try {
    if (!data.conversationId || !Array.isArray(data.messages) || data.messages.length === 0) {
      return NextResponse.json(
        { error: 'Missing required fields: conversationId and messages array' },
        { status: 400 }
      )
    }

    const recordsToCreate = data.messages.map((message) => ({
      fields: {
        name: message.name?.toString(),
        text: message.text,
        role: message.role,
        student_persona: message.studentPersona,
        llm_prompt: message.llmPrompt,
        student_task: message.studentTask,
        _conversation: [data.conversationId],
      },
    }))

    const records = await base('Messages').create(recordsToCreate)

    return NextResponse.json({
      success: true,
      messages: records.map(record => ({
        id: record.id,
        ...record.fields
      }))
    })
  } catch (error) {
    console.error('Error saving messages:', error)
    return NextResponse.json(
      { error: 'Failed to save messages' },
      { status: 500 }
    )
  }
}

async function getConversation(conversationId: string) {
  try {
    if (!conversationId) {
      return NextResponse.json(
        { error: 'Missing conversation_id' },
        { status: 400 }
      )
    }

    // Get conversation details
    const conversation = await base('Conversations').find(conversationId)

    // Get all messages for this conversation
    const messages = await base('Messages').select({
      filterByFormula: `SEARCH("${conversationId}", {_conversation})`,
      sort: [{ field: 'created_at', direction: 'asc' }]
    }).all()

    const messagesData = messages.map((record) => {
      const fields = record.fields as Record<string, unknown>
      const text = (fields['text'] as string) ?? (fields['Text'] as string) ?? ''
      const role = (fields['role'] as string) ?? (fields['Role'] as string) ?? null
      const studentPersona =
        (fields['student_persona'] as string | undefined) ??
        (fields['StudentPersona'] as string | undefined)
      const llmPrompt =
        (fields['llm_prompt'] as string | undefined) ??
        (fields['LLMPrompt'] as string | undefined)
      const studentTask =
        (fields['student_task'] as string | undefined) ??
        (fields['StudentTask'] as string | undefined)

      return {
        id: record.id,
        text,
        role,
        studentPersona,
        llmPrompt,
        studentTask,
        conversationId,
      }
    })

    return NextResponse.json({
      success: true,
      conversation: {
        id: conversation.id,
        ...conversation.fields,
        messages: messagesData
      }
    })
  } catch (error) {
    console.error('Error getting conversation:', error)
    return NextResponse.json(
      { error: 'Failed to get conversation' },
      { status: 500 }
    )
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'Airtable API route is active',
    actions: [
      'create_conversation - POST with { action: "create_conversation", data: { title?: string } }',
      'save_message - POST with { action: "save_message", data: MessageRecord }',
      'save_messages - POST with { action: "save_messages", data: { conversation_id: string, messages: MessageRecord[] } }',
      'get_conversation - POST with { action: "get_conversation", data: { conversation_id: string } }'
    ]
  })
}
