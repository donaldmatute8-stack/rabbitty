import { redirect } from "next/navigation";
import { auth } from "@rabbitty/auth";
import Setup2faClient from "./Setup2faClient";

export const dynamic = "force-dynamic";

/** Enrolamiento obligatorio de TOTP (fuera del layout del dashboard). */
export default async function Setup2faPage() {
  const session = await auth();
  if (!session) redirect("/login");
  return <Setup2faClient />;
}
