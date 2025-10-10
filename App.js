import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import NewCalculationScreen from './screens/NewCalculationScreen';
import RecordsScreen from './screens/RecordsScreen';
import RecordDetailScreen from './screens/RecordDetailScreen';

const Stack = createStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="New">
        <Stack.Screen name="New" component={NewCalculationScreen} options={{ title: 'New Calculation' }} />
        <Stack.Screen name="Records" component={RecordsScreen} options={{ title: 'Saved Records' }} />
        <Stack.Screen name="RecordDetail" component={RecordDetailScreen} options={{ title: 'Invoice Detail' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}