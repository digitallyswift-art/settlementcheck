import EnterCockpit from './EnterCockpit';

/**
 * The middleware shows this in place of any cockpit page the visitor may not open yet. The layout
 * draws the sign-in form. Once that succeeds, EnterCockpit reloads the page first asked for.
 */
export default function CockpitSignInPage() {
  return <EnterCockpit />;
}
