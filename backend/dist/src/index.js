"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const auth_1 = __importDefault(require("./routes/auth"));
const admin_1 = __importDefault(require("./routes/admin"));
const portal_1 = __importDefault(require("./routes/portal"));
dotenv_1.default.config();
const app = (0, express_1.default)();
app.use((0, cors_1.default)());
app.use(express_1.default.json({ limit: '2mb' }));
app.use('/api/auth', auth_1.default);
app.use('/api/admin', admin_1.default);
app.use('/api', portal_1.default);
app.get('/', (_req, res) => {
    res.json({ message: 'Backend университетского портала работает.' });
});
const PORT = Number(process.env.PORT || 5000);
app.listen(PORT, () => {
    console.log(`Backend запущен на http://localhost:${PORT}`);
});
