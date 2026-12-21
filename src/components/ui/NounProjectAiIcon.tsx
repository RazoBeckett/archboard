type NounProjectAiIconProps = {
  size?: number;
};

export function NounProjectAiIcon({ size = 24 }: NounProjectAiIconProps) {
  return (
    <span
      aria-hidden="true"
      className="noun-project-ai-icon block [flex:0_0_auto] [background-color:currentColor] [mask-image:url('/icons/nounproject-ai-8290797.png')] [mask-size:contain] [mask-position:center] [mask-repeat:no-repeat] [-webkit-mask-image:url('/icons/nounproject-ai-8290797.png')] [-webkit-mask-position:center] [-webkit-mask-repeat:no-repeat] [-webkit-mask-size:contain]"
      style={{ width: size, height: size }}
    />
  );
}
