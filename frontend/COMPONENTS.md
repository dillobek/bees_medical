# 📱 BookMed - Komponentlar Tuzilishi

## 🎯 Umumiy Ma'lumot

Bu loyiha barcha sahifalar komponentlarga bo'lingan va har bir sahifada Back button mavjud.

---

## 📁 Komponentlar Tuzilishi

```
mydent-app-main/
├── components/
│   └── BackButton.tsx              # Universal Back Button komponenti
│
├── app/
│   ├── user/
│   │   ├── page.tsx                # User asosiy sahifa
│   │   └── components/
│   │       ├── BackButton.tsx      # User Back Button
│   │       ├── HomePage.tsx        # Home - Yaqinlashgan navbatlar
│   │       ├── ProfilePage.tsx     # Profil sahifasi
│   │       ├── UserMenu.tsx        # Bottom Navigation
│   │       ├── RegisterPage.tsx    # Ro'yxatdan o'tish
│   │       ├── LangPage.tsx        # Til tanlash
│   │       ├── BookingFlow.tsx     # Navbat olish (6 qadam)
│   │       ├── AppointmentsList.tsx # Navbatlar ro'yxati
│   │       └── DiagnosesList.tsx   # Tashxislar ro'yxati
│   │
│   ├── doctor/
│   │   └── page.tsx                # Doctor sahifasi (komponentlarga bo'lingan)
│   │       ├── DoctorLogin         # Doctor login
│   │       ├── AppointmentsTab     # Navbatlar
│   │       ├── AddPatientTab       # Bemor qo'shish
│   │       ├── ScheduleTab         # Jadval
│   │       ├── TimeOffTab          # Dam olish
│   │       └── SettingsTab         # Sozlamalar
│   │
│   ├── admin/
│   │   └── page.tsx                # Admin sahifasi (komponentlarga bo'lingan)
│   │       ├── AdminLogin          # Admin login
│   │       ├── FounderPanel        # Founder panel
│   │       └── OwnerPanel          # Clinic Owner panel
│   │
│   └── page.tsx                    # Bosh sahifa (3 ta panel link)
```

---

## ✨ Asosiy Xususiyatlar

### 1. **Back Button** ⬅️
Har bir login/registration sahifasida Back button mavjud:

```typescript
// User Registration
<RegisterPage 
  onBack={() => setLang(null)}  // Til tanlashga qaytadi
/>

// Doctor Login
<DoctorLogin 
  onBack={() => window.history.back()} 
/>

// Admin Login
<AdminLogin 
  onBack={() => window.history.back()} 
/>
```

### 2. **Auto-Refresh** 🔄
Navbat statusi avtomatik yangilanadi:

```typescript
// UserMenu.tsx
const [refreshTrigger, setRefreshTrigger] = useState(0);

const handleNavigate = (newView: string) => {
  setView(newView as MenuView);
  if (newView === 'home' || newView === 'appointments') {
    triggerRefresh(); // Auto-refresh!
  }
};
```

### 3. **Responsive Design** 📱💻
Barcha komponentlar responsive:

- **Mobile**: < 768px
- **Tablet**: 768px - 1023px  
- **Desktop**: ≥ 1024px

```typescript
// Misol
className="text-sm md:text-base p-3 md:p-4 w-5 md:w-6"
```

### 4. **Bottom Navigation** 📱
User panel'da zamonaviy bottom navigation:

- 🏠 **Bosh sahifa** - Home
- 📅 **Navbat** - Booking
- 👤 **Profil** - Profile

---

## 🔧 Har Bir Komponentning Vazifasi

### User Components

| Komponent | Vazifasi | Xususiyatlari |
|-----------|----------|---------------|
| **LangPage** | Til tanlash | UZ/RU tanlash |
| **RegisterPage** | Ro'yxatdan o'tish | Phone, Name, Telegram integration, **Back button** |
| **HomePage** | Asosiy sahifa | Yaqinlashgan navbatlar, Quick actions |
| **ProfilePage** | Profil | User ma'lumotlari, Tashxislar link, Logout |
| **UserMenu** | Navigation | Bottom nav, Auto-refresh trigger |
| **BookingFlow** | Navbat olish | 6 qadam: Region → Clinic → Specialty → Doctor → Date → Confirm |
| **AppointmentsList** | Navbatlar | Status, Cancel, Diagnosis ko'rsatish |
| **DiagnosesList** | Tashxislar | Doctor xulosalari |

### Doctor Components

| Komponent | Vazifasi | Xususiyatlari |
|-----------|----------|---------------|
| **DoctorLogin** | Login | Phone + Password, **Back button** |
| **AppointmentsTab** | Navbatlar | Date filter, Status update, Complete modal |
| **AddPatientTab** | Bemor qo'shish | Manual appointment creation |
| **ScheduleTab** | Jadval | Weekly schedule management |
| **TimeOffTab** | Dam olish | Time off days management |
| **SettingsTab** | Sozlamalar | Price, Service time settings |

### Admin Components

| Komponent | Vazifasi | Xususiyatlari |
|-----------|----------|---------------|
| **AdminLogin** | Login | Founder/Owner role, **Back button** |
| **FounderPanel** | Founder | Regions, Clinics, Owners, Specialties, Doctors, Users |
| **OwnerPanel** | Clinic Owner | Dashboard, Doctors, Appointments, Patients |

---

## 🚀 Ishlatish

### 1. **User Panel**
```
Bosh sahifa → Til tanlash → Register → Home
                                    ↓
                    ┌───────────┬───────────┐
                    ↓           ↓           ↓
                Booking    Appointments  Profile
```

### 2. **Doctor Panel**
```
Bosh sahifa → Doctor Login → Dashboard
                                 ↓
            ┌──────┬──────────┬────────┬──────────┐
            ↓      ↓          ↓        ↓          ↓
        Navbatlar  Bemor     Jadval   Dam olish  Sozlamalar
```

### 3. **Admin Panel**
```
Bosh sahifa → Admin Login → Founder/Owner
                                ↓
                    CRUD operations for all entities
```

---

## 📝 Code Standards

### Component Structure
```typescript
import { useState } from 'react';
import BackButton from './BackButton';

interface ComponentProps {
  user: any;
  lang: 'UZ' | 'RU';
  onBack?: () => void;
}

export default function Component({ user, lang, onBack }: ComponentProps) {
  // State
  const [state, setState] = useState();

  // Functions
  const handler = () => {};

  // Render
  return (
    <div>
      {onBack && <BackButton onBack={onBack} lang={lang} />}
      {/* Content */}
    </div>
  );
}
```

### Responsive Classes
```typescript
// Spacing
p-3 md:p-4 lg:p-6

// Text
text-xs md:text-sm lg:text-base

// Icons
w-4 h-4 md:w-5 md:h-5

// Layout
grid-cols-1 md:grid-cols-2 lg:grid-cols-3
```

---

## 🐛 Xatoliklarni Hal Qilish

### 1. Date/Time NaN Muammosi ✅
```typescript
// ✅ To'g'ri
const formatDate = (dateStr: string) => {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    // Format...
  } catch {
    return dateStr;
  }
};
```

### 2. Status Yangilanmaslik ✅
```typescript
// ✅ Refresh trigger ishlatish
useEffect(() => {
  loadData();
}, [loadData, refreshTrigger]);
```

### 3. Back Button Yo'qligi ✅
```typescript
// ✅ Har bir form'da onBack prop
<LoginForm onBack={() => window.history.back()} />
```

---

## 🎨 Styling

### Colors
- **User**: Blue (#3B82F6)
- **Doctor**: Green (#10B981)
- **Admin**: Purple (#8B5CF6)

### Common Classes
```css
.card = bg-white rounded-xl border shadow-sm p-6
.btn-primary = bg-blue-600 text-white rounded-lg px-4 py-2 hover:bg-blue-700
.input = w-full border rounded-lg px-3 py-2
```

---

## 📊 Performance Optimizatsiya

1. **useCallback** - Function memorization
2. **useMemo** - Expensive calculations
3. **Lazy loading** - Code splitting
4. **Pagination** - Large lists
5. **Debouncing** - Search inputs

---

## 🔐 Authentication Flow

```
User Storage (Zustand + Persist)
├── currentUser    (Patient)
├── doctorUser     (Doctor)
└── adminUser      (Founder/Owner)
```

---

## 📞 Support

Agar savol bo'lsa, kodlarni ko'rib chiqing:
- Har bir komponent'da comments bor
- Function nomlari descriptive
- Props tiplari TypeScript bilan

---

## ✅ Checklist

- [x] Barcha sahifalar komponentlarga bo'lingan
- [x] Har bir login/registration'da Back button
- [x] Responsive design (Mobile, Tablet, Desktop)
- [x] Auto-refresh appointment status
- [x] Date/Time formatlash tuzatilgan
- [x] Bottom navigation (User panel)
- [x] TypeScript types
- [x] Error handling
- [x] Code comments

---

**🎉 Loyiha to'liq ishlaydi va modularity tuzilgan!**
