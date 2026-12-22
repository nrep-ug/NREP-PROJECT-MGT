'use client';

import { useState, useEffect } from 'react';
import { Card, Spinner } from 'react-bootstrap';
import { useAuth } from '@/hooks/useAuth';
import { databases, Query, COLLECTIONS, DB_ID } from '@/lib/appwriteClient';
import AppLayout from '@/components/AppLayout';
import UserProfileView from '@/components/user/UserProfileView';
import ChangePasswordCard from '@/components/user/ChangePasswordCard';
import Toast, { useToast } from '@/components/Toast';

export default function StaffProfilePage() {
    const { user, loading: authLoading } = useAuth();
    const { toast, showToast, hideToast } = useToast();

    const [profileData, setProfileData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (user) {
            loadProfile();
        }
    }, [user]);

    const loadProfile = async () => {
        try {
            setLoading(true);
            // Fetch full profile from pms_users based on accountId
            const response = await databases.listDocuments(
                DB_ID,
                COLLECTIONS.USERS,
                [
                    Query.equal('accountId', user.authUser?.$id || user.id),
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
                // Fallback to basic user data if document doesn't exist (shouldn't happen for valid staff)
                console.warn('Profile document not found, using basic auth data');
                setProfileData({
                    firstName: user.firstName || user.name.split(' ')[0],
                    lastName: user.lastName || user.name.split(' ')[1] || '',
                    email: user.email,
                    username: user.username,
                    status: 'active',
                    userType: 'staff',
                    isAdmin: user.isAdmin,
                    // ... map other basic fields
                });
            }

        } catch (error) {
            console.error('Failed to load profile:', error);
            showToast('Failed to load profile details', 'danger');
        } finally {
            setLoading(false);
        }
    };

    if (authLoading || loading) {
        return (
            <AppLayout user={user}>
                <div className="text-center py-5">
                    <Spinner animation="border" />
                    <p className="mt-2 text-muted">Loading your profile...</p>
                </div>
            </AppLayout>
        );
    }

    return (
        <AppLayout user={user}>
            <Toast toast={toast} onClose={hideToast} />
            <div className="mb-4">
                <h1 className="h3 mb-3">My Profile</h1>
            </div>

            <UserProfileView user={profileData} />
            <ChangePasswordCard showToast={showToast} />
        </AppLayout>
    );
}
