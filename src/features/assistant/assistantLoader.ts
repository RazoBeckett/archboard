/** Keep the assistant runtime out of the initial application bundle. */
export function loadAssistantModule() {
  return import("./assistantAgent");
}
