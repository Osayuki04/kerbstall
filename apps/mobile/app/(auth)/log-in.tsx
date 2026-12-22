import { Redirect } from "expo-router";

/** C04 Log in: the same number-then-code flow as sign-up; a known number simply lands on its account. */
export default function LogIn() {
  return <Redirect href={{ pathname: "/(auth)/phone", params: { next: "login" } }} />;
}
