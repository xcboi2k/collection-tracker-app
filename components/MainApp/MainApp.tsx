
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'

import UserStore from '@/stores/UserStore'
import AuthNavigator from '../navigators/AuthNavigator'
import SettingsNavigator from '../navigators/SettingsNavigator'
import TabNavigator from '../navigators/TabNavigator'

import useSync from '@/hooks/useSync'

const Stack = createNativeStackNavigator()

const MainApp = () => {
    const isLoggedIn = UserStore((state) => state.isLoggedIn)
    const user = UserStore((state) => state.user)

    // Automatically sync when authenticated and online.
    const {
        status,
        isSyncing,
        error,
        syncNow,
        retrySync,
    } = useSync(isLoggedIn ? user?.id : null)

    return (
        <NavigationContainer>
            <Stack.Navigator
                screenOptions={{
                    headerShown: false,
                }}
                id=""
            >
                {isLoggedIn === true ? (
                    <>
                        <Stack.Screen
                            name="MainMenuTab"
                            component={TabNavigator}
                        />
                        <Stack.Screen
                            name="Settings"
                            component={SettingsNavigator}
                        />
                    </>
                ) : (
                    <Stack.Screen
                        name="Auth"
                        component={AuthNavigator}
                    />
                )}
            </Stack.Navigator>
        </NavigationContainer>
    )
}

export default MainApp
