import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { BrandColors } from '@/constants/theme';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';

export default function SplashScreen() {
  const router = useRouter();
  const { user, isRestoringSession } = useAuth();

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [rippleAnim] = useState(() => new Animated.Value(0.85));
  const [rippleOpacity] = useState(() => new Animated.Value(0.7));
  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [exitFade] = useState(() => new Animated.Value(1));
  const timerCompletedRef = useRef(false);
  const hasNavigatedRef = useRef(false);
  const userRef = useRef(user);
  const restoringRef = useRef(isRestoringSession);

  useEffect(() => {
    userRef.current = user;
    restoringRef.current = isRestoringSession;
  }, [user, isRestoringSession]);

  const navigateNext = useCallback(() => {
    if (hasNavigatedRef.current) return;
    hasNavigatedRef.current = true;
    if (userRef.current) {
      router.replace(resolveDashboardRoute(userRef.current));
    } else {
      router.replace('/login');
    }
  }, [router]);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
      ])
    );

    const rippleLoop = Animated.loop(
      Animated.parallel([
        Animated.timing(rippleAnim, {
          toValue: 1.6,
          duration: 1300,
          useNativeDriver: true,
        }),
        Animated.timing(rippleOpacity, {
          toValue: 0,
          duration: 1300,
          useNativeDriver: true,
        }),
      ])
    );

    pulseLoop.start();
    rippleLoop.start();

    const exitTimer = setTimeout(() => {
      Animated.timing(exitFade, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }).start();
    }, 2600);

    const navTimer = setTimeout(() => {
      timerCompletedRef.current = true;
      if (!restoringRef.current) {
        navigateNext();
      }
    }, 3000);

    return () => {
      pulseLoop.stop();
      rippleLoop.stop();
      clearTimeout(exitTimer);
      clearTimeout(navTimer);
    };
  }, [exitFade, fadeAnim, navigateNext, pulseAnim, rippleAnim, rippleOpacity]);

  useEffect(() => {
    if (timerCompletedRef.current && !isRestoringSession) {
      navigateNext();
    }
  }, [isRestoringSession, navigateNext]);

  return (
    <Pressable
      style={styles.container}
      onPress={() => {
        if (!isRestoringSession) {
          navigateNext();
        }
      }}
    >
      <Animated.View
        style={[
          styles.contentWrapper,
          {
            opacity: Animated.multiply(fadeAnim, exitFade),
          },
        ]}
      >
        <View style={styles.centerStage}>
          <Animated.View
            style={[
              styles.radarRipple,
              {
                transform: [{ scale: rippleAnim }],
                opacity: rippleOpacity,
              },
            ]}
          />

          <Animated.View
            style={[
              styles.shieldWrapper,
              { transform: [{ scale: pulseAnim }] },
            ]}
          >
            <Image
              source={require('@/assets/images/logo-shield.png')}
              style={styles.shieldImage}
              resizeMode="contain"
            />
          </Animated.View>

          <Text style={styles.brandTitle}>
            Suraksha <Text style={styles.brandAccent}>AI</Text>
          </Text>
          <Text style={styles.tagline}>
            AI-ASSISTED DISASTER INFORMATION VERIFICATION
          </Text>
        </View>

        <View style={styles.footerPill}>
          <View style={styles.statusDot} />
          <Text style={styles.statusLabel}>Syncing disaster sensor grid...</Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  contentWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarRipple: {
    position: 'absolute',
    width: 175,
    height: 175,
    borderRadius: 87.5,
    borderWidth: 2,
    borderColor: BrandColors.sensorTeal,
  },
  shieldWrapper: {
    width: 140,
    height: 155,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  shieldImage: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    letterSpacing: -0.5,
  },
  brandAccent: {
    color: BrandColors.alertOrange,
  },
  tagline: {
    fontSize: 10,
    fontWeight: '700',
    color: BrandColors.textSecondary,
    letterSpacing: 1.1,
    marginTop: 6,
    textAlign: 'center',
  },
  footerPill: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 48 : 36,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BrandColors.sensorTeal,
    marginRight: 8,
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primaryNavy,
  },
});
