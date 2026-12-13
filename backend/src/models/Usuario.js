import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const usuarioSchema = new mongoose.Schema(
  {
    nombre: {
      type: String,
      required: true,
      trim: true,
    },
    correo: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
      select: false,
    },
    rol: {
      type: String,
      enum: ["analista", "evaluador", "admin", "jefatura"],
      required: true,
      default: "analista",
    },
    // Una cuenta desactivada no inicia sesión ni aparece en los selectores, pero su nombre se
    // conserva en el historial de las solicitudes (trazabilidad de responsables).
    activo: { type: Boolean, default: true },
    desactivadoEn: { type: Date, default: null },
  },
  { timestamps: true }
);

usuarioSchema.pre("save", async function hashPassword() {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

usuarioSchema.methods.compararPassword = function compararPassword(passwordIngresada) {
  return bcrypt.compare(passwordIngresada, this.password);
};

export default mongoose.model("Usuario", usuarioSchema);
