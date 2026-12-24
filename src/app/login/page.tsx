// The login page. The sample problem on the left is picked on the server for each visit (src/lib/loginSample.ts);
// the form is in LoginClient.tsx.
import LoginClient from "./LoginClient";
import { pickLoginSample } from "@/lib/loginSample";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
    const sample = await pickLoginSample();
    return <LoginClient sample={sample} />;
}
