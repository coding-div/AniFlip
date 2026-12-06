import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "react-native";

import { AppShell } from "./src/app/AppShell";

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar barStyle="dark-content" />
      <AppShell />
    </GestureHandlerRootView>
  );
}
