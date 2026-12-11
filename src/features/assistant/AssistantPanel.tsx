import type { ChatAttachment, ChatMessage } from "./AssistantChat";
import { AssistantChat } from "./AssistantChat";

export type AssistantPanelProps = {
  messages: Array<ChatMessage>;
  busy: boolean;
  input: string;
  attachments: Array<ChatAttachment>;
  error: string;
  onSend: (text?: string, attachments?: Array<ChatAttachment>) => void;
  onStop: () => void;
  onInputChange: (value: string) => void;
  onAttachmentsChange: (attachments: Array<ChatAttachment>) => void;
};

export function AssistantPanel(props: AssistantPanelProps) {
  return <AssistantChat {...props} />;
}
