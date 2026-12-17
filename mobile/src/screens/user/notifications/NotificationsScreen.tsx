import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Href, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { BrandColors } from '@/constants/theme';
import { useUserDashboard } from '@/context/UserDashboardContext';
import { AppNotification } from '@/types/dashboard';

export default function NotificationsScreen() {
  const router = useRouter();
  const {
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  } = useUserDashboard();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const visible = useMemo(() => {
    return filter === 'unread'
      ? notifications.filter((n) => !n.read)
      : notifications;
  }, [notifications, filter]);

  const iconForCategory = (
    cat: AppNotification['category']
  ): keyof typeof Ionicons.glyphMap => {
    switch (cat) {
      case 'Alert':
        return 'warning-outline';
      case 'SOS':
        return 'radio-outline';
      case 'Rescuer':
        return 'chatbubbles-outline';
      case 'Report':
        return 'megaphone-outline';
      default:
        return 'shield-checkmark-outline';
    }
  };

  const handleClearAll = () => {
    Alert.alert(
      'Clear Notifications',
      'Remove all notifications from your notification centre?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: clearNotifications,
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <DashboardTopBar title="Notifications" showBack />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.toolbar}>
          <View style={styles.filterGroup}>
            <TouchableOpacity
              style={[styles.filterBtn, filter === 'all' && styles.filterBtnActive]}
              onPress={() => setFilter('all')}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === 'all' && styles.filterTextActive,
                ]}
              >
                All ({notifications.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.filterBtn,
                filter === 'unread' && styles.filterBtnActive,
              ]}
              onPress={() => setFilter('unread')}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === 'unread' && styles.filterTextActive,
                ]}
              >
                Unread ({unreadCount})
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.actionLinks}>
            {unreadCount > 0 ? (
              <TouchableOpacity onPress={markAllNotificationsRead}>
                <Text style={styles.linkText}>Mark all read</Text>
              </TouchableOpacity>
            ) : null}
            {notifications.length > 0 ? (
              <TouchableOpacity onPress={handleClearAll}>
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {visible.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="notifications-off-outline" size={32} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No notifications yet</Text>
          </View>
        ) : (
          visible.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.card, !item.read && styles.cardUnread]}
              onPress={() => {
                markNotificationRead(item.id);
                if (item.targetRoute) {
                  router.push(item.targetRoute as Href);
                }
              }}
              activeOpacity={0.82}
            >
              <View style={styles.iconBox}>
                <Ionicons
                  name={iconForCategory(item.category)}
                  size={20}
                  color={item.read ? '#64748B' : BrandColors.primaryNavy}
                />
              </View>
              <View style={styles.body}>
                <View style={styles.topRow}>
                  <Text style={styles.category}>{item.category}</Text>
                  <Text style={styles.time}>{item.timestamp}</Text>
                </View>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.desc}>{item.body}</Text>
                {!item.read ? (
                  <Text style={styles.unreadHint}>Tap to mark read</Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  scrollContent: { padding: 18, paddingBottom: 40 },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  filterGroup: { flexDirection: 'row', gap: 8 },
  filterBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  filterBtnActive: {
    backgroundColor: BrandColors.primaryNavy,
    borderColor: BrandColors.primaryNavy,
  },
  filterText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  filterTextActive: { color: '#FFFFFF' },
  actionLinks: { flexDirection: 'row', gap: 12 },
  linkText: { fontSize: 12, fontWeight: '700', color: BrandColors.sensorTeal },
  clearText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 36,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: { fontSize: 13, fontWeight: '600', color: '#64748B', marginTop: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  cardUnread: {
    borderColor: '#BAE6FD',
    backgroundColor: '#F0F9FF',
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  body: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  category: { fontSize: 10, fontWeight: '800', color: BrandColors.sensorTeal },
  time: { fontSize: 10, color: '#64748B' },
  title: { fontSize: 14, fontWeight: '800', color: BrandColors.primaryNavy },
  desc: { fontSize: 12, color: '#475569', marginTop: 3, lineHeight: 17 },
  unreadHint: {
    fontSize: 10,
    fontWeight: '700',
    color: BrandColors.alertOrange,
    marginTop: 6,
  },
});
