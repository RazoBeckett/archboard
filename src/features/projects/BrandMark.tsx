import { useRenderedTheme } from "../themes/renderedColors";

export function BrandMark({ onClick, variant }: { onClick?: () => void; variant?: "black" | "white" }) {
  const theme = useRenderedTheme();
  const logoVariant = variant ?? (theme === "dark" ? "white" : "black");
  const content = (
    <img
      src={logoVariant === "white" ? "/archboard_logo-white-text.svg" : "/archboard_logo-black-text.svg"}
      alt="Archboard"
      className="block [height:34px] [width:auto] shrink-0 max-[700px]:[.home-header>.brand-mark_&]:max-w-full [.settings-header_&]:h-7 max-[760px]:[.settings-header_&]:w-[min(160px,_40vw)] max-[760px]:[.settings-header_&]:max-w-full max-[380px]:[.settings-header_&]:w-[min(132px,_38vw)]"
    />
  );
  return onClick ? (
    <button
      className="brand-mark flex [min-width:215px] items-center gap-2.5 [padding:0] max-[1200px]:[min-width:180px] [.auth-showcase_&]:relative [.auth-showcase_&]:z-[1] max-[700px]:[.home-header>&]:max-w-40 max-[700px]:[.home-header>&]:min-w-0 max-[700px]:[.home-header>&]:[flex:1_1_auto] max-[760px]:[.settings-header_&]:min-w-0"
      type="button"
      onClick={onClick}
      title="Go to home"
      aria-label="Go to home"
    >
      {content}
    </button>
  ) : (
    <div className="brand-mark flex [min-width:215px] items-center gap-2.5 max-[1200px]:[min-width:180px] [.auth-showcase_&]:relative [.auth-showcase_&]:z-[1] max-[700px]:[.home-header>&]:max-w-40 max-[700px]:[.home-header>&]:min-w-0 max-[700px]:[.home-header>&]:[flex:1_1_auto]">
      {content}
    </div>
  );
}
