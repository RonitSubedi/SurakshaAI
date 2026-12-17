import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { SampleDataNotice } from '@/components/cards/SampleDataNotice';
import { BrandColors } from '@/constants/theme';
import { useUserDashboard } from '@/context/UserDashboardContext';

export default function ChatWithRescuerScreen() {
  const router = useRouter();
  const { activeSos, chatMessages, sendChatMessage } = useUserDashboard();
  const [draft, setDraft] = useState('');

  const assigned = activeSos?.assignedRescuer;

  const handleSend = () => {
    if (!draft.trim()) return;
    sendChatMessage(draft);
    setDraft('');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <DashboardTopBar title="Chat with Rescuer" showBack />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        {!assigned ? (
          <View style={styles.emptyState}>
            <View style={styles.lockCircle}>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={34}
                color={BrandColors.primaryNavy}
              />
            </View>
            <Text style={styles.emptyTitle}>No Authorized Rescuer Assigned Yet</Text>
            <Text style={styles.emptyDesc}>
              For security and privacy, direct messaging is only enabled once an
              authorized rescuer is assigned to your active emergency request.
            </Text>
            <TouchableOpacity
              style={styles.sosLinkBtn}
              onPress={() => router.push('/(user)/sos')}
            >
              <Text style={styles.sosLinkText}>Go to SOS Emergency Page</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.flex}>
            {/* Assigned Rescuer Banner */}
            <View style={styles.rescuerBanner}>
              <View style={styles.rescuerAvatar}>
                <Ionicons name="medkit" size={20} color="#FFFFFF" />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rescuerName}>{assigned.name}</Text>
                <Text style={styles.rescuerOrg}>
                  {assigned.designation} • {assigned.organization}
                </Text>
              </View>
              <View style={styles.verifiedChip}>
                <Ionicons name="shield-checkmark" size={12} color="#15803D" />
                <Text style={styles.verifiedText}>Authorized</Text>
              </View>
            </View>

            <View style={styles.noticeWrap}>
              <SampleDataNotice text="Chat UI prepared for real-time WebSocket / backend messaging integration." />
            </View>

            <ScrollView
              contentContainerStyle={styles.messagesList}
              showsVerticalScrollIndicator={false}
            >
              {chatMessages.map((msg) => {
                if (msg.sender === 'system') {
                  return (
                    <View key={msg.id} style={styles.systemBubble}>
                      <Text style={styles.systemText}>{msg.text}</Text>
                    </View>
                  );
                }
                const isUser = msg.sender === 'user';
                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.bubble,
                      isUser ? styles.userBubble : styles.rescuerBubble,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bubbleText,
                        isUser ? styles.userText : styles.rescuerText,
                      ]}
                    >
                      {msg.text}
                    </Text>
                    <Text
                      style={[
                        styles.bubbleMeta,
                        isUser ? styles.userMeta : styles.rescuerMeta,
                      ]}
                    >
                      {msg.timestamp} {isUser ? `• ${msg.status}` : ''}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>

            {/* Quick Reply Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickRow}
            >
              {[
                'We are on the roof / upper floor',
                'Need medical first aid',
                'Water level rising nearby',
              ].map((quick) => (
                <TouchableOpacity
                  key={quick}
                  style={styles.quickChip}
                  onPress={() => sendChatMessage(quick)}
                >
                  <Text style={styles.quickText}>{quick}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Composer */}
            <View style={styles.composer}>
              <TextInput
                style={styles.input}
                placeholder="Type message to assigned rescuer..."
                placeholderTextColor="#94A3B8"
                value={draft}
                onChangeText={setDraft}
              />
              <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
                <Ionicons name="send" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  flex: { flex: 1 },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
  },
  lockCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 18,
  },
  sosLinkBtn: {
    backgroundColor: BrandColors.primaryNavy,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 18,
  },
  sosLinkText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  rescuerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  rescuerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: BrandColors.primaryNavy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rescuerName: { fontSize: 14, fontWeight: '800', color: BrandColors.primaryNavy },
  rescuerOrg: { fontSize: 11, color: '#64748B', marginTop: 1 },
  verifiedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  verifiedText: { fontSize: 10, fontWeight: '700', color: '#15803D' },
  noticeWrap: { paddingHorizontal: 16, paddingTop: 10 },
  messagesList: { padding: 16, gap: 10 },
  systemBubble: {
    alignSelf: 'center',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  systemText: { fontSize: 11, fontWeight: '600', color: '#475569' },
  bubble: { maxWidth: '82%', borderRadius: 14, padding: 12 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: BrandColors.primaryNavy },
  rescuerBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bubbleText: { fontSize: 13, lineHeight: 18 },
  userText: { color: '#FFFFFF' },
  rescuerText: { color: BrandColors.primaryNavy },
  bubbleMeta: { fontSize: 10, marginTop: 4 },
  userMeta: { color: '#CBD5E1', textAlign: 'right' },
  rescuerMeta: { color: '#94A3B8' },
  quickRow: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  quickChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickText: { fontSize: 11, fontWeight: '600', color: BrandColors.primaryNavy },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  input: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 13,
    color: BrandColors.primaryNavy,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BrandColors.sensorTeal,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
