import { ChatClient } from '@/components/chat/ChatClient'

export const metadata = { title: 'Chat · BuildOS' }

export default async function ChatPage({ params }: { params: Promise<{ id?: string[] }> }) {
  const { id } = await params
  return <ChatClient chatId={id?.[0] ?? null} />
}
