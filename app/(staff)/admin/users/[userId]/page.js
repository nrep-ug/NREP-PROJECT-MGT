'use client';

import { useState, useEffect } from 'react';
import { Button } from 'react-bootstrap';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { databases, Query, COLLECTIONS, DB_ID } from '@/lib/appwriteClient';
import { AdminDenied, AdminHeader, AdminLoading, AdminPage } from '@/components/admin/AdminUI';
import UserProfileView from '@/components/user/UserProfileView';
import Toast, { useToast } from '@/components/Toast';

export default function AdminUserDetailsPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const params = useParams();
    const { userId } = params; // This is the ACCOUNT ID
    const { toast, showToast, hideToast } = useToast();

    const [profileData, setProfileData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (user?.isAdmin && userId) {
            loadUserProfile();
        }
    }, [user, userId]);

    const loadUserProfile = async () => {
        try {
            setLoading(true);

            // We are Admin, query by Account ID
            const response = await databases.listDocuments(
                DB_ID,
                COLLECTIONS.USERS,
                [
                    Query.equal('accountId', userId),
                    Query.limit(1)
                ]
            );

            if (response.documents.length > 0) {
                const profile = response.documents[0];

                // Fetch supervisor name if supervisorId exists
                if (profile.supervisorId) {
                    try {
                        const supervisorRes = await databases.listDocuments(
                            DB_ID,
                            COLLECTIONS.USERS,
                            [
                                Query.equal('accountId', profile.supervisorId),
                                Query.limit(1)
                            ]
                        );

                        if (supervisorRes.documents.length > 0) {
                            const supervisor = supervisorRes.documents[0];
                            profile.supervisorName = `${supervisor.firstName} ${supervisor.lastName}`;
                        }
                    } catch (supErr) {
                        console.error('Failed to fetch supervisor details:', supErr);
                    }
                }

                setProfileData(profile);
            } else {
                showToast('User not found', 'danger');
                setTimeout(() => router.push('/admin/users'), 2000);
            }

        } catch (error) {
            console.error('Failed to load user profile:', error);
            showToast('Failed to load user details', 'danger');
        } finally {
            setLoading(false);
        }
    };

    if (authLoading || (user?.isAdmin && loading)) return <AdminLoading user={user} message="Loading user profile..." />;
    if (!user?.isAdmin) return <AdminDenied user={user} />;

    return (
        <AdminPage user={user}>
            <Toast toast={toast} onClose={hideToast} />

            <AdminHeader
                icon="bi-person-vcard"
                title="User Details"
                description="Contact details, roles and access"
                backLabel="Back to Users"
                onBack={() => router.push('/admin/users')}
                actions={(
                    <Button onClick={() => router.push(`/admin/users/${userId}/edit`)}>
                        <i className="bi bi-pencil" aria-hidden="true" />Edit User
                    </Button>
                )}
            />

            <UserProfileView user={profileData} showAdminControls={true} />
        </AdminPage>
    );
}
