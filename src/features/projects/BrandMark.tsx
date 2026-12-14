import { Button } from "../../components/ui/Button";
import { useRenderedTheme } from "../themes/renderedColors";

export function BrandMark({ onClick, variant }: { onClick?: () => void; variant?: "black" | "white" }) {
  const theme = useRenderedTheme();
  const logoVariant = variant ?? (theme === "dark" ? "white" : "black");
  const content = (
    <img
      src={logoVariant === "white" ? "/archboard_logo-white-text.svg" : "/archboard_logo-black-text.svg"}
      alt="Archboard"
      className="brand-mark-img block [height:34px] [width:auto] shrink-0"
    />
  );
  return onClick ? (
    <Button
      variant="bare"
      className="brand-mark brand-mark-button flex [min-width:215px] items-center gap-2.5 [padding:0] max-[1200px]:[min-width:180px]"
      type="button"
      onClick={onClick}
      title="Go to home"
      aria-label="Go to home"
    >
      {content}
    </Button>
  ) : (
    <div className="brand-mark flex [min-width:215px] items-center gap-2.5 max-[1200px]:[min-width:180px]">
      {content}
    </div>
  );
}
