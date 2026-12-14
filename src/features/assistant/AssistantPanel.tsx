import { ASSISTANT_OPERATIONS_ENABLED } from "./assistant.constants";
import type { AssistantChatProps } from "./AssistantChat";
import { AssistantChat } from "./AssistantChat";
import { AssistantUnavailableNotice } from "./AssistantUnavailableNotice";

export type AssistantPanelProps = AssistantChatProps;

export function AssistantPanel(props: AssistantPanelProps) {
  if (!ASSISTANT_OPERATIONS_ENABLED) {
    return <AssistantUnavailableNotice className="[align-content:center]" />;
  }

  return <AssistantChat {...props} />;
}
