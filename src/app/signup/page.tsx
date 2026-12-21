import { Suspense } from "react";
import { SignupForm } from "../login/LoginForm";
export const metadata = { title: "Create account" };
export default function Page() {
  return <Suspense><SignupForm /></Suspense>;
}
