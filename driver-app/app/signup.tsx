import { router } from "expo-router";
import { useState } from "react";
import {
  Alert,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { API_BASE_URL } from "@/constants/api";

export default function SignupScreen() {
  const [name, setName] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [busNumber, setBusNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSignup = async () => {
    if (
      !name.trim() ||
      !licenseNo.trim() ||
      !busNumber.trim() ||
      !password ||
      !confirmPassword
    ) {
      Alert.alert("Missing fields", "Please fill all fields.");
      return;
    }

    if (password.length < 4) {
      Alert.alert("Weak password", "Password should be at least 4 characters.");
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert(
        "Password mismatch",
        "Password and confirm password must match.",
      );
      return;
    }

    try {
      setIsLoading(true);

      const response = await fetch(`${API_BASE_URL}/api/drivers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
          licenseNumber: licenseNo.trim().toUpperCase(),
          password,
          busNumber: busNumber.trim().toUpperCase(),
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        Alert.alert("Sign up failed", payload.message || "Unable to sign up");
        return;
      }

      Alert.alert("Success", "Sign up complete. Please log in.");
      router.replace("/");
    } catch {
      Alert.alert(
        "Network error",
        "Could not reach server. Check API URL and server status.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <Text style={styles.title}>Driver Sign Up</Text>

        <Text style={styles.label}>Name</Text>
        <TextInput
          placeholder="Enter name"
          placeholderTextColor="#6B7280"
          style={styles.input}
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.label}>License Number</Text>
        <TextInput
          autoCapitalize="characters"
          placeholder="Enter license number"
          placeholderTextColor="#6B7280"
          style={styles.input}
          value={licenseNo}
          onChangeText={setLicenseNo}
        />

        <Text style={styles.label}>Bus Number</Text>
        <TextInput
          autoCapitalize="characters"
          placeholder="Enter bus number"
          placeholderTextColor="#6B7280"
          style={styles.input}
          value={busNumber}
          onChangeText={setBusNumber}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          placeholder="Enter password"
          placeholderTextColor="#6B7280"
          secureTextEntry
          style={styles.input}
          value={password}
          onChangeText={setPassword}
        />

        <Text style={styles.label}>Confirm Password</Text>
        <TextInput
          placeholder="Enter password again"
          placeholderTextColor="#6B7280"
          secureTextEntry
          style={styles.input}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />

        <Pressable
          style={[styles.primaryButton, isLoading && styles.buttonDisabled]}
          onPress={handleSignup}
          disabled={isLoading}
        >
          <Text style={styles.primaryButtonText}>
            {isLoading ? "Creating account..." : "Sign Up"}
          </Text>
        </Pressable>

        <Pressable
          style={styles.secondaryButton}
          onPress={() => router.replace("/")}
        >
          <Text style={styles.secondaryButtonText}>
            Already have an account? Login
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F6FBF7",
  },
  container: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  title: {
    fontSize: 30,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 8,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: "#C9D8CD",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
  },
  primaryButton: {
    marginTop: 22,
    backgroundColor: "#0E9F6E",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  secondaryButton: {
    marginTop: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#0E9F6E",
    fontSize: 14,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.7,
  },
});
