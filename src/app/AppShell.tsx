import { StyleSheet, Text, View } from "react-native";

export function AppShell() {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.wordmark}>AniFlip</Text>
        <Text style={styles.version}>0.1.0 · Foundation</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.mark} accessibilityElementsHidden>
          <View style={styles.frameBack} />
          <View style={styles.frameFront}>
            <View style={styles.playTriangle} />
          </View>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          Your animation studio
        </Text>
        <Text style={styles.description}>
          The Android app foundation is in place. Drawing and animation tools
          are not implemented yet.
        </Text>
      </View>

      <Text style={styles.footer}>
        Built to work offline. Your projects stay on this device.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F6F7FB",
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 20,
  },
  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  wordmark: {
    color: "#18223A",
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  version: {
    color: "#66708A",
    fontSize: 12,
    fontWeight: "600",
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  mark: {
    width: 92,
    height: 92,
    marginBottom: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  frameBack: {
    position: "absolute",
    width: 54,
    height: 66,
    borderRadius: 14,
    backgroundColor: "#9D7BFF",
    transform: [{ rotate: "11deg" }, { translateX: 8 }, { translateY: -2 }],
  },
  frameFront: {
    width: 54,
    height: 66,
    borderRadius: 14,
    backgroundColor: "#3E62F5",
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-8deg" }, { translateX: -6 }, { translateY: 3 }],
  },
  playTriangle: {
    width: 0,
    height: 0,
    marginLeft: 4,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderLeftWidth: 13,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "#FFFFFF",
  },
  title: {
    color: "#18223A",
    fontSize: 25,
    fontWeight: "800",
    letterSpacing: -0.7,
    textAlign: "center",
  },
  description: {
    maxWidth: 330,
    marginTop: 12,
    color: "#66708A",
    fontSize: 15,
    lineHeight: 23,
    textAlign: "center",
  },
  footer: {
    color: "#8A93A8",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
