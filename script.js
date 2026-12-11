const byId = id => document.getElementById(id);
const statusLabel = {
    confirmed: 'Confirmed', checked_in: 'Checked in', cancelled: 'Cancelled',
    no_show: 'No-show', reserved: 'Reserved', picked_up: 'Picked up', returned: 'Returned'
};

let user;
let section = 'rooms';
let books = [];
let refreshId = 0;

async function request(path, method = 'GET', body) {
    const tabId = sessionStorage.getItem(TAB_SESSION_KEY);
    if (!tabId) {
        location.replace('login.html');
        throw new Error('Please sign in first.');
    }
    const options = {
        method,
        credentials: 'same-origin',
        headers: { 'X-Library-Tab': tabId }
    };
    if (body !== undefined) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }
    const response = await fetch(API + path, options);
    if (response.status === 401) {
        sessionStorage.removeItem(TAB_SESSION_KEY);
        location.replace('login.html');
        throw new Error('Please sign in again.');
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Request failed.');
    return data;
}

function element(tag, content, className) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    if (className) node.className = className;
    return node;
}

function action(label, handler, disabled = false) {
    const button = element('button', label);
    button.type = 'button';
    button.disabled = disabled;
    if (handler) button.addEventListener('click', handler);
    return button;
}

function renderList(id, values, render, empty) {
    const target = byId(id);
    target.replaceChildren();
    for (const value of values) target.append(render(value));
    if (!values.length) target.append(element('p', empty, 'empty'));
}

function timeSlot(hour) {
    return `${String(hour).padStart(2, '0')}:00–${String(hour + 1).padStart(2, '0')}:00`;
}

function setNotice(message, error = false) {
    byId('notice').textContent = message;
    byId('notice').classList.toggle('has-error', error);
}

async function change(button, path, method, body) {
    button.disabled = true;
    try {
        const data = await request(path, method, body);
        await refresh();
        setNotice(data.message);
    } catch (error) {
        await refresh();
        setNotice(error.message, true);
    } finally {
        button.disabled = false;
    }
}

function roomCard(room, date, groupSize) {
    const card = element('article', '', 'card');
    const slots = element('div', '', 'slot-buttons');
    card.append(element('h3', room.name), element('p', `Up to ${room.capacity} students`), slots);
    for (const slot of room.slots) {
        const label = timeSlot(slot.hour) + (slot.remainingOnly ? ' · remaining time' : '');
        slots.append(action(label, event => change(event.currentTarget, '/bookings', 'POST', {
            roomId: room.id, hour: slot.hour, date, groupSize
        })));
    }
    if (!room.slots.length) slots.append(element('p', 'No slots available.'));
    return card;
}

function bookingRow(booking) {
    const row = element('article', '', 'record');
    const details = element('div');
    const buttons = element('div', '', 'actions');
    details.append(element('h3', booking.room), element('p',
        `${booking.booking_date} · ${timeSlot(booking.slot_hour)} · Group of ${booking.group_size}`));
    if (user.role === 'admin') details.append(element('p', booking.student));
    buttons.append(element('span', statusLabel[booking.status], 'badge'));
    for (const [allowed, label, route] of [
        [booking.canCancel, 'Cancel', 'cancel'],
        [booking.canCheckIn, 'Check in', 'check-in'],
        [booking.canMarkNoShow, 'No-show', 'no-show']
    ]) {
        if (allowed) buttons.append(action(label,
            event => change(event.currentTarget, `/bookings/${booking.id}/${route}`, 'PUT', {})));
    }
    row.append(details, buttons);
    return row;
}

function bookCard(book) {
    const card = element('article', '', 'card');
    card.append(element('h3', book.title), element('p', book.author));
    if (user.role === 'admin') {
        card.append(element('span', book.available ? 'Available' : 'Unavailable', 'badge'));
    } else {
        card.append(action(book.available ? 'Reserve' : 'Unavailable', event => {
            change(event.currentTarget, '/loans', 'POST', { bookId: book.id });
        }, !book.available));
    }
    return card;
}

function renderBooks() {
    const query = byId('search').value.trim().toLowerCase();
    const matches = books.filter(book => `${book.title} ${book.author}`.toLowerCase().includes(query));
    renderList('book-list', matches, bookCard, 'No books match your search.');
}

function loanRow(loan) {
    const row = element('article', '', 'record');
    const details = element('div');
    const buttons = element('div', '', 'actions');
    details.append(element('h3', loan.title));
    if (loan.due_date) details.append(element('p', `Due ${loan.due_date}`));
    buttons.append(element('span', statusLabel[loan.status], 'badge'));
    if (user.role === 'admin') {
        details.append(element('p', loan.student));
        if (loan.status === 'reserved') {
            const label = element('label', 'Due date');
            const dueDate = element('input');
            dueDate.type = 'date';
            dueDate.min = user.today;
            dueDate.required = true;
            label.append(dueDate);
            buttons.append(label, action('Confirm pickup', event => {
                if (dueDate.reportValidity()) {
                    change(event.currentTarget, `/loans/${loan.id}/pickup`, 'PUT', { dueDate: dueDate.value });
                }
            }));
        }
        if (loan.status === 'picked_up') {
            buttons.append(action('Record return',
                event => change(event.currentTarget, `/loans/${loan.id}/return`, 'PUT', {})));
        }
    }
    row.append(details, buttons);
    return row;
}

async function refresh() {
    const id = ++refreshId;
    const staff = user.role === 'admin';
    try {
        if (section === 'books') {
            const [catalog, loans] = await Promise.all([request('/books'), request('/loans')]);
            if (id !== refreshId) return;
            books = catalog;
            renderBooks();
            renderList('loan-list', loans, loanRow, 'No book reservations yet.');
            return;
        }

        const date = byId('date').value;
        const groupSize = Number(byId('group').value);
        if (!date || (!staff && !byId('group').checkValidity())) {
            byId('room-list').replaceChildren();
            return;
        }
        const query = '?date=' + encodeURIComponent(date);
        const bookingsRequest = request('/bookings' + query);
        const [bookings, rooms] = await Promise.all([bookingsRequest, staff ? [] : request('/rooms' + query)]);
        if (id !== refreshId) return;
        if (!staff) {
            renderList('room-list', rooms.filter(room => room.capacity >= groupSize),
                room => roomCard(room, date, groupSize), 'No rooms fit this group size.');
        }
        renderList('booking-list', bookings, bookingRow, 'No room bookings to show.');
    } catch (error) {
        if (id === refreshId) setNotice(error.message, true);
    }
}

function showSection(next) {
    section = next;
    const showRooms = next === 'rooms';
    byId('rooms-section').hidden = !showRooms;
    byId('books-section').hidden = showRooms;
    byId('rooms-tab').setAttribute('aria-pressed', String(showRooms));
    byId('books-tab').setAttribute('aria-pressed', String(!showRooms));
    setNotice('');
    refresh();
}

async function start() {
    try {
        user = await request('/me');
        byId('account').textContent = user.username;
        byId('date').value = user.today;
        if (user.role === 'admin') {
            byId('heading').textContent = 'Welcome admin';
            byId('booking-heading').textContent = 'Room bookings';
            byId('loan-heading').textContent = 'Book loans';
            byId('group-field').hidden = true;
            byId('group').required = false;
        } else {
            byId('date').min = user.today;
        }

        byId('dashboard').hidden = false;
        byId('rooms-tab').addEventListener('click', () => showSection('rooms'));
        byId('books-tab').addEventListener('click', () => showSection('books'));
        byId('room-filter').addEventListener('submit', event => {
            event.preventDefault();
            setNotice('');
            refresh();
        });
        byId('date').addEventListener('change', refresh);
        byId('group').addEventListener('input', refresh);
        byId('search').addEventListener('input', renderBooks);
        byId('logout').addEventListener('click', async () => {
            try {
                await request('/auth/logout', 'POST', {});
                sessionStorage.removeItem(TAB_SESSION_KEY);
                location.replace('login.html');
            } catch (error) {
                setNotice(error.message, true);
            }
        });
        await refresh();
    } catch (error) {
        byId('dashboard').hidden = false;
        setNotice(error.message, true);
    }
}

start();
