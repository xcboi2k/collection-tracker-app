import * as Sentry from '@sentry/react-native'

import LoaderStore from '@/stores/LoaderStore'
import { showToast } from '@/utils/showToast'
import { supabase } from '@/utils/supabase'
import { cleanAuthError } from '@/utils/errors/cleanError'
import UserStore from '@/stores/UserStore'
import { saveLocalUser } from '@/backend/services/localUserService'
import { checkLocalMigration, migrateSupabaseData } from '@/backend/services/supabaseMigrationService'

export default function useLoginUser() {
    const startLoading = LoaderStore((state) => state.startLoading)
    const stopLoading = LoaderStore((state) => state.stopLoading)

    const setLoggedIn = UserStore((state) => state.setLoggedIn)
    const setUser = UserStore((state) => state.setUser)

    const loginUser = async (values, { resetForm }) => {
        console.log(values)
        startLoading()
        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: values.email,
                password: values.password,
            })

            console.log('response:', data)
            console.log('error:', error)
            if (error) {
                stopLoading()
                showToast('error', 'Error', cleanAuthError(error))
                Sentry.captureException(
                    `Failed to login user in ${values.email}. ${cleanAuthError(error)}`
                )
            } else {
                // 1. Save user locally
                await saveLocalUser({
                    id: data.user.id,
                    email: data.user.email!,
                    displayName:
                    data.user.user_metadata?.display_name ?? null,
                });
            
                // 2. Migrate existing Supabase data
                await migrateSupabaseData(data.user.id);
                await checkLocalMigration(data.user.id);
            
                // 3. Update authentication state
                setUser({
                    id: data.user.id,
                    email: data.user.email,
                    ...data.user.user_metadata,
                });
                setLoggedIn();
            
                // 4. Show success
                showToast(
                    'success',
                    'Success',
                    'Successfully logged in'
                );
                stopLoading()
            }
        } catch (error) {
            //setting state of user feedback stores to initialize user feedback components
            stopLoading()
            await new Promise((resolve) => setTimeout(resolve, 100))
            showToast('error', 'Error', `Service not available right now.`)
            Sentry.captureException(
                `Failed to login user in ${values.email}. Service not available right now. ${error}`
            )
        }
    }

    return { loginUser }
}
