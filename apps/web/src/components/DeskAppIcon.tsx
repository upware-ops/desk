// The production icon, as GitHub shows the Desk app, whatever this build's channel.
import appIconUrl from "../../../../assets/prod/desk-black-web-apple-touch-180.png";

export function DeskAppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}
