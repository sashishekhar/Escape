import { getScope, getStudyMode, isDenied } from "@/lib/identity";
import { Nav } from "./nav";

/** Reads who's signed in and how they study, then renders the client nav (inside a Suspense boundary). */
export async function NavServer() {
  const scope = await getScope();
  if (isDenied(scope)) return <Nav mode={null} account={false} />;
  return <Nav mode={await getStudyMode(scope)} account={scope.kind === "user"} />;
}
