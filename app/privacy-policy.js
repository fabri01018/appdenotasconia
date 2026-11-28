import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

const PUBLIC_PRIVACY_POLICY_URL = 'https://fabri01018.github.io/privacypolici/privacy-policy.html';

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <ThemedText style={styles.sectionTitle}>{title}</ThemedText>
      {children}
    </View>
  );
}

function Body({ children }) {
  return <ThemedText style={styles.body}>{children}</ThemedText>;
}

function Bullet({ children }) {
  return (
    <View style={styles.bulletRow}>
      <ThemedText style={styles.bulletMark}>•</ThemedText>
      <ThemedText style={styles.bulletText}>{children}</ThemedText>
    </View>
  );
}

function PolicyLink({ href, children }) {
  return (
    <ThemedText style={styles.link} onPress={() => Linking.openURL(href)}>
      {children}
    </ThemedText>
  );
}

export default function PrivacyPolicyScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const router = useRouter();

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.header, { borderBottomColor: isDark ? '#3a3a3c' : 'rgba(0,0,0,0.08)' }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton} accessibilityRole="button">
          <Ionicons name="arrow-back" size={24} color={isDark ? '#fff' : '#11181C'} />
        </TouchableOpacity>
        <ThemedText style={styles.headerTitle}>Privacy Policy</ThemedText>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText style={styles.effective}>Effective date: November 25, 2026</ThemedText>
        <View style={styles.publicLink}>
          <PolicyLink href={PUBLIC_PRIVACY_POLICY_URL}>{PUBLIC_PRIVACY_POLICY_URL}</PolicyLink>
        </View>

        <View
          style={[
            styles.summary,
            {
              backgroundColor: isDark ? '#1c1c1e' : '#f1f5f9',
              borderLeftColor: '#0a7ea4',
            },
          ]}
        >
          <Body>
            Short version: Thinknote is a local-first notes and tasks app. We do not require an account, we do not
            run ads or tracking analytics, and we do not collect or store your notes on our servers. If you
            optionally enter your own Anthropic (Claude) or Deepgram API key, your requests are sent directly from
            your device to those providers.
          </Body>
        </View>

        <Section title="1. Information We Collect">
          <Body>
            Thinknote (com.fabri1820.thinknote) does not require user registration and does not collect, transmit, or
            store personal data on developer-operated servers.
          </Body>
          <Body>All content you create in Thinknote is stored locally on your device, including:</Body>
          <Bullet>Projects, sections, tasks, subtasks, notes, tags, filters, templates, and snippets.</Bullet>
          <Bullet>App preferences (such as theme selection and default project/tag settings).</Bullet>
          <Bullet>AI chat history, custom system prompts, and any optional API keys you choose to enter.</Bullet>
        </Section>

        <Section title="2. Optional Third-Party AI & Voice Services (Bring Your Own Key)">
          <Body>
            Thinknote works completely offline without any API keys. If you choose to configure optional AI or voice
            features in AI Settings using your own API keys, the app communicates directly from your device with
            those third-party providers over encrypted connections (HTTPS / WSS):
          </Body>
          <Bullet>
            Anthropic (Claude API): When you send an AI chat message, your message, conversation history, custom
            system prompt, and any workspace items accessed by enabled AI tools (such as projects, sections, tags, or
            tasks) are transmitted directly to Anthropic's API to generate a response. See{' '}
            <PolicyLink href="https://www.anthropic.com/privacy">Anthropic's Privacy Policy</PolicyLink>.
          </Bullet>
          <Bullet>
            Deepgram: When you use optional voice transcription or text-to-speech, live microphone audio or response
            text is transmitted directly to Deepgram's API to perform speech-to-text or text-to-speech processing.
            See <PolicyLink href="https://deepgram.com/privacy">Deepgram's Privacy Policy</PolicyLink>.
          </Bullet>
          <Body>
            Your API keys are stored locally on your device and are only sent to their respective provider to
            authenticate your requests. We never see, log, or have access to your API keys, prompts, notes, or audio.
          </Body>
        </Section>

        <Section title="3. Device Permissions">
          <Body>Thinknote requests the following optional Android permissions:</Body>
          <Bullet>
            Microphone (RECORD_AUDIO and MODIFY_AUDIO_SETTINGS): Used only when you explicitly tap the voice input
            button to transcribe speech into text. Audio is never recorded in the background and is not stored on
            developer servers.
          </Bullet>
        </Section>

        <Section title="4. Analytics, Advertising, and Data Sharing">
          <Body>
            Thinknote does not display advertisements, does not use third-party advertising SDKs, does not include
            behavioral tracking or analytics SDKs, and does not sell or rent your data to any third party.
          </Body>
        </Section>

        <Section title="5. Data Retention and Deletion">
          <Body>Because your data is stored locally on your device, you have full control over it at all times. You can:</Body>
          <Bullet>Edit or delete individual projects, tasks, notes, tags, filters, snippets, and AI chat sessions in the app.</Bullet>
          <Bullet>Clear saved API keys anytime in AI Settings → API Keys.</Bullet>
          <Bullet>Erase all local data at once via Settings → Clear All Local Data.</Bullet>
          <Bullet>Remove all app data completely by uninstalling Thinknote from your device.</Bullet>
        </Section>

        <Section title="6. Children's Privacy">
          <Body>
            Thinknote is not directed to children under the age of 13, and we do not knowingly collect personal
            information from children.
          </Body>
        </Section>

        <Section title="7. Changes to This Privacy Policy">
          <Body>
            We may update this Privacy Policy from time to time (for example, if optional cloud sync or new features
            are added in future versions). Any updates will be posted at{' '}
            <PolicyLink href={PUBLIC_PRIVACY_POLICY_URL}>{PUBLIC_PRIVACY_POLICY_URL}</PolicyLink> with an updated
            effective date.
          </Body>
        </Section>

        <Section title="8. Contact Us">
          <Body>
            If you have questions about this Privacy Policy or Thinknote, contact the developer at the support email
            shown on the Google Play listing.
          </Body>
        </Section>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 8,
    marginLeft: -8,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '600',
  },
  headerSpacer: {
    width: 40,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 48,
  },
  effective: {
    fontSize: 14,
    opacity: 0.6,
    marginBottom: 8,
  },
  publicLink: {
    marginBottom: 16,
  },
  summary: {
    borderLeftWidth: 4,
    borderRadius: 8,
    padding: 14,
    marginBottom: 8,
  },
  section: {
    marginTop: 22,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingRight: 4,
  },
  bulletMark: {
    fontSize: 15,
    lineHeight: 22,
  },
  bulletText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
  },
  link: {
    color: '#0a7ea4',
    textDecorationLine: 'underline',
  },
});
