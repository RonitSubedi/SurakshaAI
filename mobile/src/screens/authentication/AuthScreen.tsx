import React from 'react';
import LoginScreen from '@/screens/authentication/LoginScreen';
import SignupScreen from '@/screens/authentication/SignupScreen';

export interface AuthScreenProps {
  mode?: 'login' | 'signup';
}

export default function AuthScreen({ mode = 'login' }: AuthScreenProps) {
  return mode === 'signup' ? <SignupScreen /> : <LoginScreen />;
}
