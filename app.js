// PRODUCTION CONFIGURATION
const SUPABASE_URL = "https://nplbuprkyzdaqkfnnkzg.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5wbGJ1cHJreXpkYXFrZm5ua3pnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ5NTc1NjQsImV4cCI6MjA5MDUzMzU2NH0.j-WUaWu5DElu_5G-lxO0P-AoIL9Bt1NL5LuQpo4VF44"; // Use your Anon Public Key
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// 1. PRODUCTION AUTH GUARD
async function checkAuth() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const loginScreen = document.getElementById('login-screen');
    const dashboardUI = document.getElementById('dashboard-ui');

    if (!session) {
        loginScreen.classList.remove('hidden');
        dashboardUI.classList.add('hidden');
    } else {
        loginScreen.classList.add('hidden');
        dashboardUI.classList.remove('hidden');
        loadDashboardData();
    }
}

// 2. ADMIN LOGIN (Check role='admin')
async function handleLogin() {
    const email = document.getElementById('admin-email').value;
    const password = document.getElementById('admin-password').value;
    const btn = document.getElementById('login-btn');

    btn.innerText = "Authenticating...";
    
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) {
        alert(error.message);
        btn.innerText = "Login";
        return;
    }

    // Role Check
    const { data: profile } = await supabaseClient
        .from('users')
        .select('role')
        .eq('id', data.user.id)
        .single();

    if (profile?.role !== 'admin') {
        alert("Access Denied: Not an Admin");
        await supabaseClient.auth.signOut();
        location.reload();
    } else {
        location.reload();
    }
}

// 3. LOAD DATA & REPLACE LOADERS
async function loadDashboardData() {
    updateStats();
    fetchPendingList();
}

async function updateStats() {
    const { count: pending } = await supabaseClient.from('users').select('*', { count: 'exact', head: true }).eq('status', 'Pending');
    const { count: approved } = await supabaseClient.from('users').select('*', { count: 'exact', head: true }).eq('status', 'Approved');
    const { count: total } = await supabaseClient.from('users').select('*', { count: 'exact', head: true });

    document.getElementById('stat-pending').innerText = pending || 0;
    document.getElementById('stat-active').innerText = approved || 0;
    document.getElementById('stat-total').innerText = total || 0;
    document.getElementById('badge-pending').innerText = pending || 0;
}

async function fetchPendingList() {
    const { data: users } = await supabaseClient.from('users').select('*').eq('status', 'Pending');
    const list = document.getElementById('pending-list');
    list.innerHTML = "";

    if (!users || users.length === 0) {
        list.innerHTML = "<p class='text-gray-400 text-center p-4'>No pending applications</p>";
        return;
    }

    users.forEach(user => {
        const div = document.createElement('div');
        div.className = "bg-white p-5 border border-gray-200 rounded-xl cursor-pointer hover:border-blue-500 transition-all shadow-sm";
        div.innerHTML = `<h4 class="font-bold text-gray-800">${user.full_name}</h4><p class="text-xs text-gray-500">IC: ${user.ic_number}</p>`;
        div.onclick = () => renderDetailView(user);
        list.appendChild(div);
    });
}

// 4. APPROVE / REJECT LOGIC
async function processApplication(userId, newStatus) {
    let reason = null;
    if (newStatus === 'Rejected') {
        reason = prompt("Enter rejection reason:");
        if (!reason) return;
    }

    const { error } = await supabaseClient
        .from('users')
        .update({ status: newStatus, rejection_reason: reason })
        .eq('id', userId);

    if (!error) {
        alert(`User ${newStatus}`);
        loadDashboardData();
        document.getElementById('detail-view').innerHTML = `<div class="p-20 text-center text-gray-400">Application processed</div>`;
    }
}
async function fetchAccessLogs() {
    const tbody = document.getElementById('logs-table-body');
    
    // 1. Fetch logs with joined user data
    const { data: logs, error } = await supabaseClient
        .from('access_logs')
        .select(`
            *,
            users ( full_name, vehicle_plate )
        `)
        .order('accessed_at', { ascending: false });

    if (error) return console.error(error);

    // 2. Update Log Stats
    const total = logs.length;
    const success = logs.filter(l => l.access_result === 'Granted').length;
    document.getElementById('log-stat-total').innerText = total;
    document.getElementById('log-stat-success').innerText = success;
    document.getElementById('log-stat-failed').innerText = total - success;

    // 3. Render Table
    tbody.innerHTML = '';
    logs.forEach(log => {
        const date = new Date(log.accessed_at).toLocaleString();
        const statusClass = log.access_result === 'Granted' 
            ? 'bg-green-100 text-green-700' 
            : 'bg-red-100 text-red-700';

        const row = `
            <tr class="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                <td class="px-6 py-4 text-xs text-gray-500">
                    <div class="flex items-center gap-2">
                        <i data-lucide="clock" class="w-3 h-3 text-gray-400"></i>
                        ${date}
                    </div>
                </td>
                <td class="px-6 py-4">
                    <p class="text-sm font-semibold text-gray-800">${log.users?.full_name || 'Unknown User'}</p>
                    <p class="text-[10px] text-gray-400">ID: ${log.user_id ? log.user_id.substring(0,8) : 'N/A'}</p>
                </td>
                <td class="px-6 py-4 text-sm text-gray-600">
                    <i data-lucide="truck" class="w-4 h-4 inline mr-1 text-gray-400"></i>
                    ${log.users?.vehicle_plate || log.scanned_token.substring(0,8)}
                </td>
                <td class="px-6 py-4 text-sm text-gray-500">
                    <i data-lucide="map-pin" class="w-4 h-4 inline mr-1 text-gray-400"></i>
                    ${log.barrier_id}
                </td>
                <td class="px-6 py-4">
                    <span class="px-3 py-1 rounded-full text-[10px] font-bold uppercase ${statusClass}">
                        ${log.access_result === 'Granted' ? 'Success' : 'Failed'}
                    </span>
                    ${log.denial_reason ? `<p class="text-[10px] text-red-400 mt-1">${log.denial_reason}</p>` : ''}
                </td>
            </tr>
        `;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    lucide.createIcons();
}
function renderDetailView(user) {
    const view = document.getElementById('detail-view');
    view.innerHTML = `
        <div class="detail-header"><h3 class="font-bold">Application Details</h3></div>
        <div class="p-8">
            <div class="bg-gray-50 rounded-xl p-6 space-y-3 mb-6">
                <p><strong>Name:</strong> ${user.full_name}</p>
                <p><strong>IC:</strong> ${user.ic_number}</p>
                <p><strong>Vehicle:</strong> ${user.vehicle_plate}</p>
            </div>
            <div class="mb-6"><img src="${user.oku_doc_url}" class="w-full h-48 object-cover rounded-lg border"></div>
            <div class="flex gap-4">
                <button onclick="processApplication('${user.id}', 'Approved')" class="flex-1 bg-green-500 text-white py-3 rounded-xl font-bold">Approve</button>
                <button onclick="processApplication('${user.id}', 'Rejected')" class="flex-1 bg-red-500 text-white py-3 rounded-xl font-bold">Reject</button>
            </div>
        </div>
    `;
}

// NAVIGATION
window.switchTab = function(tab) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    document.getElementById(`content-${tab}`).classList.remove('hidden');
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.getElementById(`tab-${tab}`).classList.add('active');

    if (tab === 'logs') {
        fetchAccessLogs();
    }
    if (tab === 'database') {
        fetchUserDatabase();
    }
};
// Listen for new parking attempts in real-time
supabaseClient
    .channel('schema-db-changes')
    .on('postgres_changes', 
        { event: 'INSERT', schema: 'public', table: 'access_logs' }, 
        (payload) => {
            console.log('New access attempt!', payload);
            fetchAccessLogs(); // Auto-refresh the table when someone scans their phone
        }
    )
    .subscribe();
async function handleLogout() {
    await supabaseClient.auth.signOut();
    location.reload();
}

async function fetchUserDatabase() {
    const tbody = document.getElementById('db-table-body');
    
    // Fetch all users except other admins
    const { data: users, error } = await supabaseClient
        .from('users')
        .select('*')
        .neq('role', 'admin')
        .order('full_name', { ascending: true });

    if (error) return console.error(error);

    // Update count text
    document.getElementById('db-count-text').innerText = `Showing ${users.length} of ${users.length} users`;

    tbody.innerHTML = '';
    users.forEach(user => {
        const statusConfig = {
            'Approved': 'bg-green-100 text-green-600',
            'Pending': 'bg-orange-100 text-orange-600',
            'Rejected': 'bg-red-100 text-red-600'
        };

        const row = `
            <tr class="hover:bg-gray-50 transition-colors group">
                <td class="px-6 py-5">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 bg-blue-50 rounded-full flex items-center justify-center text-blue-500">
                            <i data-lucide="user" class="w-5 h-5"></i>
                        </div>
                        <div>
                            <p class="text-sm font-bold text-gray-800">${user.full_name}</p>
                            <p class="text-[11px] text-gray-400">IC: ${user.ic_number}</p>
                        </div>
                    </div>
                </td>
                <td class="px-6 py-5 text-xs text-gray-500 leading-relaxed">
                    <div class="flex items-center gap-2"><i data-lucide="mail" class="w-3 h-3"></i> ${user.email || 'N/A'}</div>
                    <div class="flex items-center gap-2 mt-1"><i data-lucide="phone" class="w-3 h-3"></i> ${user.phone_number || 'N/A'}</div>
                </td>
                <td class="px-6 py-5">
                    <div class="flex items-center gap-2 text-sm text-gray-700 font-medium">
                        <i data-lucide="truck" class="w-4 h-4 text-gray-300"></i>
                        ${user.vehicle_plate}
                    </div>
                </td>
                <td class="px-6 py-5">
                    <span class="px-3 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit ${statusConfig[user.status]}">
                        <i data-lucide="${user.status === 'Approved' ? 'check' : 'clock'}" class="w-3 h-3"></i>
                        ${user.status === 'Approved' ? 'Active' : user.status}
                    </span>
                </td>
                <td class="px-6 py-5">
                    <div class="flex justify-center gap-4">
                        <button onclick="editUserStatus('${user.id}')" class="text-blue-500 hover:text-blue-700 text-xs font-semibold flex items-center gap-1">
                            <i data-lucide="edit-3" class="w-4 h-4"></i> Edit Status
                        </button>
                    </div>
                </td>
            </tr>
        `;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    lucide.createIcons();
}
// Function to toggle the dropdown visibility
function toggleNotifications() {
    const dropdown = document.getElementById('noti-dropdown');
    dropdown.classList.toggle('hidden');
}

// Function to add a live notification item to the list
function pushLiveNotification(type, title, message) {
    const container = document.getElementById('noti-items-container');
    const badge = document.getElementById('noti-badge');
    const unreadText = document.getElementById('unread-count');
    
    // Increment Badge and Text
    let currentCount = parseInt(unreadText.innerText) || 0;
    currentCount++;
    unreadText.innerText = currentCount;
    badge.innerText = currentCount;
    badge.classList.remove('hidden');

    // UI Configuration based on your design types
    const styles = {
        'new_application': { icon: 'check-circle', color: 'text-green-600', bg: 'bg-green-100', accent: 'bg-blue-600' },
        'access_granted': { icon: 'clock', color: 'text-blue-600', bg: 'bg-blue-100', accent: 'bg-transparent' },
        'system_alert': { icon: 'alert-circle', color: 'text-orange-600', bg: 'bg-orange-100', accent: 'bg-transparent' }
    };

    const config = styles[type];
    const timestamp = new Date().toLocaleString('en-MY', { 
        day: '2-digit', month: '2-digit', year: 'numeric', 
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true 
    }).toLowerCase();

    const notificationHtml = `
        <div class="p-5 border-b border-gray-50 flex gap-4 hover:bg-gray-50 transition-colors cursor-pointer relative group">
            <div class="w-10 h-10 ${config.bg} ${config.color} rounded-full flex items-center justify-center shrink-0">
                <i data-lucide="${config.icon}" class="w-5 h-5"></i>
            </div>
            <div class="flex-1">
                <div class="flex justify-between items-start">
                    <p class="text-sm font-bold text-gray-800">${title}</p>
                    <i data-lucide="x" class="w-4 h-4 text-gray-300 hover:text-gray-500 cursor-pointer"></i>
                </div>
                <p class="text-xs text-gray-500 mt-1 leading-relaxed">${message}</p>
                <p class="text-[10px] text-gray-400 mt-2 uppercase">${timestamp}</p>
            </div>
            <div class="absolute left-0 top-0 bottom-0 w-1 ${config.accent}"></div>
        </div>
    `;
    
    container.insertAdjacentHTML('afterbegin', notificationHtml);
    lucide.createIcons(); // Re-render Lucide icons for the new HTML
}

// --- SUPABASE REALTIME CHANNELS ---

// 1. Listen for new User registrations
supabaseClient
    .channel('realtime-apps')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'users' }, (payload) => {
        pushLiveNotification(
            'new_application', 
            'New OKU Application', 
            `${payload.new.full_name} has submitted a new application for review.`
        );
        updateDashboardStats(); // Refresh the counts on the overview tab automatically
    })
    .subscribe();

// 2. Listen for new Access Logs (Gate Entries)
supabaseClient
    .channel('realtime-logs')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'access_logs' }, (payload) => {
        const title = payload.new.access_result === 'Granted' ? 'Access Granted' : 'Access Denied';
        const type = payload.new.access_result === 'Granted' ? 'access_granted' : 'system_alert';
        
        pushLiveNotification(
            type, 
            title, 
            `User at ${payload.new.barrier_id} attempt result: ${payload.new.access_result}.`
        );
    })
    .subscribe();
// 3. DISABLE / EDIT STATUS LOGIC
async function editUserStatus(userId) {
    const action = confirm("Do you want to DISABLE this user? This will revoke their parking access immediately.");
    
    if (action) {
        const reason = prompt("Enter reason for disabling access (this will be shown to the user):");
        if (!reason) return;

        const { error } = await supabaseClient
            .from('users')
            .update({ 
                status: 'Rejected', 
                rejection_reason: reason 
            })
            .eq('id', userId);

        if (!error) {
            alert("User disabled successfully.");
            fetchUserDatabase();
            updateDashboardStats();
        }
    }
}

// START
checkAuth();
lucide.createIcons();