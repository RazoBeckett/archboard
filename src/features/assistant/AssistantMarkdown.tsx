import { marked } from "marked";
import { memo, useMemo } from "react";

import { RichMarkdown } from "../../components/richText";

export const AssistantMarkdown = memo(function AssistantMarkdown({
  text,
  preview = false,
}: {
  text: string;
  preview?: boolean;
}) {
  const html = useMemo(() => marked.parse(text, { async: false }), [text]);
  return (
    <div
      className={`[&_:is(h1,h2,h3,h4)]:mt-[17px] [&_:is(h1,h2,h3,h4)]:mb-2 [&_:is(h1,h2,h3,h4)]:leading-[1.3] [&_:is(h1,h2,h3,h4)]:font-[650] [&_:is(h1,h2,h3,h4)]:tracking-[-0.015em] [&_:is(h3,h4)]:text-ui-13 [&_:is(th,td)]:border [&_:is(th,td)]:border-ui-teal-290 [&_:is(th,td)]:px-2 [&_:is(th,td)]:py-1.5 [&_:is(th,td)]:text-left [&_:is(ul,ol)]:mt-ui-5 [&_:is(ul,ol)]:mb-3 [&_:is(ul,ol)]:pl-[21px] [&_:not(pre)>code]:rounded-(--ui-radius) [&_:not(pre)>code]:border [&_:not(pre)>code]:border-[#f0e4e7] [&_:not(pre)>code]:bg-[#f7f0f2] [&_:not(pre)>code]:px-ui-5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-sans [&_:not(pre)>code]:text-ui-11 [&_:not(pre)>code]:text-[#8f4556] [&_a]:text-[#126b7c] [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-[#0e4e5b] [&_blockquote]:my-2.5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#a9d0d6] [&_blockquote]:py-ui-3 [&_blockquote]:pl-ui-11 [&_blockquote]:text-[#637a81] [&_h1]:text-[17px] [&_h2]:text-ui-15 [&_li]:my-ui-3 [&_li]:pl-0.5 [&_li::marker]:text-[#78aab2] [&_p]:mb-ui-11 [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:rounded-(--ui-radius) [&_pre]:p-3 [&_pre]:font-sans [&_pre]:text-ui-11 [&_pre]:leading-[1.6] [&_pre]:[tab-size:2] [&_pre_code]:whitespace-pre [&_pre_code]:text-inherit [&_pre_code]:[font:inherit] [&_table]:block [&_table]:max-w-full [&_table]:border-collapse [&_table]:overflow-x-auto [&_table]:text-ui-11 [&_th]:bg-ui-teal-60 [&_th]:text-ui-blue-160 [&>:first-child]:mt-0 [&>:last-child]:mb-0 ${preview ? "mx-auto max-w-[780px] text-ui-14 leading-[1.7] text-ui-blue-130 [&_:is(h1,h2,h3,h4)]:text-[#284b56] [&_pre]:border [&_pre]:border-ui-teal-290 [&_pre]:bg-[#f3f7f8] [&_pre]:text-ui-blue-160" : "[&_:is(h1,h2,h3,h4)]:text-ui-blue-200 [&_pre]:mt-2.5 [&_pre]:mb-3 [&_pre]:bg-[#18323d] [&_pre]:text-[#dcecef]"}`}
    >
      <RichMarkdown html={html} />
    </div>
  );
});
