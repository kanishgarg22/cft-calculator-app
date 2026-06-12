import React from 'react';
import { TouchableOpacity, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import AuthScreen from './screens/AuthScreen';
import NewCalculationScreen from './screens/NewCalculationScreen';
import RecordsScreen from './screens/RecordsScreen';
import RecordDetailScreen from './screens/RecordDetailScreen';

const Stack = createNativeStackNavigator();

function AppNavigator() {
  const { currentUser } = useAuth();

  return (
    <NavigationContainer>
      <StatusBar style="dark" />
      {currentUser ? (
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: '#DCF0C3' },
            headerTintColor: '#1E5C0A',
            headerTitleStyle: { fontWeight: '800' },
            headerBackTitle: 'Back',
          }}
        >
          <Stack.Screen
            name="NewCalculation"
            component={NewCalculationScreen}
            options={({ navigation }) => ({
              title: 'New Calculation',
              headerRight: () => (
                <TouchableOpacity onPress={() => navigation.navigate('Records')} style={{ marginRight: 4 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#1E5C0A' }}>📁 Records</Text>
                </TouchableOpacity>
              ),
            })}
          />
          <Stack.Screen
            name="Records"
            component={RecordsScreen}
            options={{ title: 'My Records' }}
          />
          <Stack.Screen
            name="RecordDetail"
            component={RecordDetailScreen}
            options={{ title: 'Invoice Detail' }}
          />
        </Stack.Navigator>
      ) : (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Auth" component={AuthScreen} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppNavigator />
    </AuthProvider>
  );
}
