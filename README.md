# Tiktok Live
โปรเจกต์ Node.js + Express + Socket.IO สำหรับจำลองเครื่องพิมพ์ของขวัญ TikTok LIVE แบบแนวตั้ง ไม่ต้องใช้เครื่องพิมพ์จริง

## เริ่มต้นบน Windows
1. แตก ZIP แล้วเปิดโฟลเดอร์ live-gift-printer ใน VS Code
2. ติดตั้ง Node.js 20 ขึ้นไป (แนะนำ 22 หรือ 24) จาก https://nodejs.org/
3. เปิด Terminal ในโฟลเดอร์โปรเจกต์ แล้วรัน

```powershell
npm ci
npm start
```

4. เปิด http://localhost:3000 ใน Chrome หรือ Edge
5. กด “ส่งของขวัญจำลอง” และดูเครื่องพิมพ์ที่หน้าตัวอย่าง หรือเปิด http://localhost:3000/overlay.html
6. ใส่ Username TikTok ของไลฟ์ (ไม่ต้องใส่รหัสผ่าน) แล้วกดเชื่อมต่อเมื่อกำลัง LIVE จริง
7. ตั้งชื่อหรือ ID ของขวัญที่ต้องการรับ (เช่น Rose หรือ ID ที่ตรวจสอบจากไลฟ์จริง; ว่าง = รับทุกชนิด) และกดบันทึก

## TikTok LIVE Studio
- เปิด LIVE Studio ใน Windows ด้วยบัญชีที่มีสิทธิ์ไลฟ์
- เพิ่ม Source ประเภท Link (ถ้าบัญชีรองรับ) แล้วใส่ http://localhost:3000/overlay.html ตั้งขนาด 1080 × 1920
- ถ้า Link ไม่รองรับ localhost ให้เปิด URL ใน Chrome แล้วจับภาพหน้าต่างด้วย Window Capture
- OBS Studio: เพิ่ม Browser Source และใส่ URL เดียวกัน; ต้องมีสิทธิ์สตรีมไป TikTok จึงจะส่งภาพขึ้น LIVE ได้
- เปิด Terminal ของ Node.js ค้างไว้ตลอดเวลาไลฟ์; ไม่ต้องใช้โดเมนหรือเช่าเซิร์ฟเวอร์
- การทดสอบจำลองมีป้าย DEMO เพื่อแยกจากรายการจริง ล้างคิวและปิดรายการจำลองก่อนขึ้นไลฟ์

## ความสามารถ
- รับ Gift events จากไลฟ์จริงผ่าน tiktok-live-connector 2.6.0 (ไม่ใช่ SDK ทางการ)
- รวมการส่งของขวัญต่อเนื่องเป็นหนึ่งใบเมื่อจบ streak และแสดงจำนวนบนกระดาษ
- จัดคิว FIFO สูงสุด 100 รายการ; แสดงทีละใบ และรายการล่าสุด 30 รายการ
- ใช้รูปโปรไฟล์ที่มากับข้อมูลของขวัญ; หากโหลดไม่ได้จะแสดงรูปแทน
- การตั้งค่าและประวัติเป็นข้อมูลชั่วคราวใน RAM; หายเมื่อปิดโปรแกรม
- ใช้เฉพาะเครื่องนี้ (127.0.0.1); ไม่เปิดให้เข้าจากอินเทอร์เน็ต
- หลีกเลี่ยงการเผยแพร่ข้อมูลเกินจำเป็น แจ้งผู้ชมว่าชื่อ/รูปจะปรากฏใน LIVE และใช้ตามข้อกำหนด TikTok

## ข้อจำกัด
ไลบรารีเป็น API ไม่เป็นทางการ และอาจเปลี่ยนหรือหยุดทำงานได้ ไลฟ์จริงยังต้องทดสอบกับบัญชีของผู้ใช้; บางการเชื่อมต่ออาจต้องใช้ Euler Stream API key หรือมีค่าใช้จ่าย/โควตา ให้ตรวจสอบกับผู้ให้บริการก่อนใช้งาน หากจำเป็นให้ตั้งค่า key ใน environment variable โดยไม่ใส่ในหน้าเว็บ

PowerShell:
```powershell
$env:EULER_API_KEY = "your-key"
npm start
```

ถ้า port 3000 ถูกใช้งานแล้ว:
```powershell
$env:PORT = "3001"
npm start
```

ตรวจสอบ unit tests:
```powershell
npm test
```

เอกสาร connector: https://github.com/zerodytrash/TikTok-Live-Connector
เอกสาร OBS Browser Source: https://obsproject.com/kb/browser-source

โปรเจกต์นี้ไม่มี node_modules อยู่ใน ZIP ให้ใช้ npm ci เพื่อติดตั้ง dependencies จาก package-lock.json
