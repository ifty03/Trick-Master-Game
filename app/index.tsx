import { useAuth } from "@clerk/expo";
import { Redirect } from "expo-router";
import { LogoLoading } from "@/components/royal";

export default function Index() {
  const { isSignedIn, isLoaded } = useAuth();

  if (!isLoaded) {
    return <LogoLoading />;
  }

  if (isSignedIn) {
    return <Redirect href="/(home)/lobby" />;
  }

  return <Redirect href="/(auth)/sign-in" />;
}
