<div align="center">

# POSE & PICS
### Photography Studio Management System

*A Web-Based Photography Studio Booking and Management System*

![React](https://img.shields.io/badge/React-Frontend-61DAFB?style=for-the-badge&logo=react)
![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?style=for-the-badge&logo=node.js)
![Express](https://img.shields.io/badge/Express-API-000000?style=for-the-badge&logo=express)
![MySQL](https://img.shields.io/badge/MySQL-Database-4479A1?style=for-the-badge&logo=mysql)
![Status](https://img.shields.io/badge/Status-Development-orange?style=for-the-badge)

**Batangas State University**
**The National Engineering University — Balayan Campus**

---

</div>

## 📖 About the Project

Pose & Pics is a web-based photography studio management system designed to simplify appointment scheduling, customer transactions, studio operations, and photography session monitoring.

The system provides a centralized platform for administrators, staff, and clients to manage their respective activities efficiently through an organized and user-friendly interface.

## 🎯 Project Objectives

- Simplify photography appointment scheduling.
- Minimize booking conflicts and double reservations.
- Improve customer and appointment record management.
- Monitor photography sessions through a digital queue.
- Streamline payment verification and photo delivery tracking.
- Provide organized analytics and business reports.

## ✨ System Features

### 👨‍💼 Administrator

- Interactive dashboard
- Appointment and booking management
- Smart booking calendar
- QR code scanning and check-in
- Photography package management
- Staff and account management
- Payment verification
- Session countdown and monitoring
- Photo delivery tracking
- Custom date-range analytics
- Notifications and activity logs

### 👨‍💻 Staff

- Daily appointment monitoring
- Client check-in through QR codes
- Live queue monitoring
- Photography session management
- Customer information viewing
- Assigned studio activities

### 👤 Client

- Account registration and login
- Online appointment booking
- Photography package selection
- Appointment history
- Digital QR code
- Real-time queue monitoring
- Payment proof submission
- Photo delivery status
- Notifications and feedback

## 🛠️ Technology Stack

| Technology | Purpose |
|------------|---------|
| React.js | Frontend interface |
| Vite | Frontend build tool |
| Tailwind CSS | Interface styling |
| Node.js | Backend runtime |
| Express.js | REST API |
| Sequelize | Database ORM |
| MySQL / MariaDB | Local database |
| JWT | Authentication |
| bcryptjs | Password hashing |
| Recharts | Analytics visualization |
| jsQR | QR code scanning |
| GitHub | Version control |

## ☁️ Cloud Deployment

The project is being prepared for the following cloud architecture:

| Platform | Purpose | Status |
|----------|---------|--------|
| Vercel | Frontend hosting | Planned |
| Render | Backend hosting | Planned |
| Supabase | PostgreSQL database and file storage | Planned |
| GitHub | Source code repository | Active |

### Target System Architecture

```mermaid
flowchart TD
    A[Administrator] --> D[React Frontend]
    B[Staff] --> D
    C[Client] --> D
    D --> E[Express REST API]
    E --> F[PostgreSQL Database]
    E --> G[Private File Storage]

    subgraph Vercel
        D
    end

    subgraph Render
        E
    end

    subgraph Supabase
        F
        G
    end
```

The current local version uses MySQL. PostgreSQL
compatibility will be implemented before cloud deployment.

## 📂 Project Structure

```text
Pose-and-Pict/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── pages/
│   │   │   ├── admin/
│   │   │   ├── staff/
│   │   │   ├── client/
│   │   │   └── public/
│   │   └── services/
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   └── server.js
│   ├── scripts/
│   ├── tests/
│   └── package.json
│
├── .gitignore
├── package.json
└── README.md
```

## 🚀 Local Installation

### Prerequisites

- Node.js and npm
- Git
- XAMPP
- Visual Studio Code

### Clone the Repository

```bash
git clone https://github.com/johnmarkjebulan/Pose-and-Pict.git
cd Pose-and-Pict
```

### Install Dependencies

```bash
npm install
```

### Database Configuration

Start MySQL using the XAMPP Control Panel.

Create a local database named:

```sql
CREATE DATABASE IF NOT EXISTS pose_and_pics;
```

Configure the backend environment variables in
`backend/.env` using the provided environment template.

Never publish database passwords, JWT secrets,
or private customer information.

### Initialize a Fresh Database

```bash
npm run db:init --workspace=backend
```

Back up existing databases before performing database changes.

### Start the Backend

```bash
npm run dev:backend
```

### Start the Frontend

Open another terminal.

```bash
npm run dev:frontend
```

Open the local URL displayed in the terminal.

## 🔐 Security

- Role-based access control
- JWT authentication
- Password hashing
- Protected API endpoints
- Server-side input validation
- Restricted payment proof access
- Environment-based secret management

## 🧪 Testing

```bash
npm run test:backend
npm run build
```

Manual testing is also required for appointment booking,
QR scanning, payment verification, and role-based workflows.

## 👨‍💻 Developer

**John Mark Angelo Jebulan**

Developer and Repository Owner

[![GitHub](https://img.shields.io/badge/GitHub-johnmarkjebulan-181717?style=for-the-badge&logo=github)](https://github.com/johnmarkjebulan)

### Academic Institution

**Batangas State University — The National Engineering University**

Balayan Campus

College of Informatics and Computing Sciences

## 📊 Project Status

- [x] System design and development
- [x] Administrator, Staff, and Client modules
- [x] Local database integration
- [ ] Final cloud database migration
- [ ] Render backend deployment
- [ ] Vercel frontend deployment
- [ ] Online system verification

## 🌐 Live Website

The official website link will be available after
successful cloud deployment and system verification.

## 📄 Academic Purpose

This system was developed for academic purposes and
to demonstrate the practical application of web development,
database management, software engineering, and system integration.

---

<div align="center">

### 📸 POSE & PICS

**Simplifying Studio Operations Through Technology**

Maintained by John Mark Angelo Jebulan.

**Copyright © 2026 Pose & Pics. All rights reserved.**

</div>

