import { useAuth } from "@clerk/expo";
import { Redirect } from "expo-router";
import { SignInWait } from "@/components/SignInWait";

export default function Index() {
  const { isSignedIn, isLoaded } = useAuth();

  if (!isLoaded) {
    return <SignInWait />;
  }

  if (isSignedIn) {
    return <Redirect href="/(home)/lobby" />;
  }

  return <Redirect href="/(auth)/sign-in" />;
}
