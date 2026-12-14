import { useQuery } from '@tanstack/react-query';
import { databases, Query, COLLECTIONS, DB_ID, account } from '@/lib/appwriteClient';

export const adminKeys = {
    users: ['users'],
    usersList: (filters) => [...adminKeys.users, 'list', { ...filters }],
    organization: ['organization'],
    orgDetail: (id) => [...adminKeys.organization, id],
};

export function useUsers(organizationId, options = {}) {
    const {
        page = 1,
        limit = 25,
        search = '',
        roleFilter = '',
        statusFilter = '',
        userTypeFilter = '',
    } = options;

    return useQuery({
        queryKey: adminKeys.usersList({ organizationId, page, limit, search, roleFilter, statusFilter, userTypeFilter }),
        queryFn: async () => {
            if (!organizationId) return { users: [], total: 0 };

            // Build query filters
            const queries = [
                Query.limit(limit),
                Query.offset((page - 1) * limit),
                Query.orderAsc('firstName')
            ];

            // Add search filter if provided
            if (search) {
                queries.push(Query.search('firstName', search));
            }

            // Add role filter if provided
            if (roleFilter) {
                queries.push(Query.equal('roles', roleFilter));
            }

            // Add status filter if provided
            if (statusFilter) {
                queries.push(Query.equal('status', statusFilter));
            }

            // Add user type filter if provided
            if (userTypeFilter) {
                queries.push(Query.equal('userType', userTypeFilter));
            }

            // Fetch users from the users collection
            const response = await databases.listDocuments(
                DB_ID,
                COLLECTIONS.USERS,
                queries
            );

            return {
                users: response.documents,
                total: response.total,
                page,
                limit,
                totalPages: Math.ceil(response.total / limit),
            };
        },
        enabled: !!organizationId,
        staleTime: 30000, // Consider data fresh for 30 seconds
    });
}

export function useOrganization(organizationId) {
    return useQuery({
        queryKey: adminKeys.orgDetail(organizationId),
        queryFn: async () => {
            return await databases.getDocument(
                DB_ID,
                COLLECTIONS.ORGANIZATIONS,
                organizationId
            );
        },
        enabled: !!organizationId,
    });
}

/** Whole-system totals for the admin dashboard. A count that fails is null. */
export function useAdminCounts(organizationId) {
    return useQuery({
        queryKey: [...adminKeys.users, 'counts', organizationId],
        queryFn: async () => {
            const count = async (collection, queries) => {
                try {
                    const response = await databases.listDocuments(DB_ID, collection, [...queries, Query.limit(1)]);
                    return response.total;
                } catch (error) {
                    console.error('Admin count failed:', error);
                    return null;
                }
            };
            const inOrganization = Query.equal('organizationId', organizationId);
            const [users, activeUsers, staff, clients, projects, activeProjects] = await Promise.all([
                count(COLLECTIONS.USERS, []),
                count(COLLECTIONS.USERS, [Query.equal('status', 'active')]),
                count(COLLECTIONS.USERS, [Query.equal('userType', 'staff')]),
                count(COLLECTIONS.USERS, [Query.equal('userType', 'client')]),
                count(COLLECTIONS.PROJECTS, [inOrganization]),
                count(COLLECTIONS.PROJECTS, [inOrganization, Query.equal('status', 'active')]),
            ]);
            return { users, activeUsers, staff, clients, projects, activeProjects };
        },
        enabled: !!organizationId,
        staleTime: 30000,
    });
}
