import os
import time

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request

# Membaca konfigurasi rahasia dari file .env
load_dotenv()

app = Flask(__name__)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()


def demo_answer(feature, text):
    """Memberikan jawaban demo saat API key kosong atau API gagal."""
    text = text.strip()

    if feature == "translate":
        return (
            "Mode demo: hasil terjemahan AI belum aktif. "
            "Isi GEMINI_API_KEY di file .env untuk menggunakan translator."
        )

    if feature == "generate":
        return (
            f"Mode demo — ide untuk permintaanmu:\n\n"
            f"Topik: {text}\n\n"
            "Tambahkan API key Gemini di file .env agar Tara bisa membuat "
            "teks lengkap sesuai permintaan."
        )

    if feature == "study":
        return (
            f"Mode demo — pertanyaan belajarmu: {text}\n\n"
            "Coba pecah topik ini menjadi bagian kecil, cari konsep utamanya, "
            "lalu buat contoh sederhana. Tambahkan API key Gemini di file .env "
            "untuk mendapatkan penjelasan dan contoh yang lebih lengkap."
        )

    return (
        f"Hai! Aku Tara AI. Pesanmu: “{text}”\n\n"
        "Saat ini aku sedang dalam mode demo. Tambahkan API key Gemini di file "
        ".env agar aku bisa menjawab dengan AI."
    )


def ask_gemini(prompt):
    """Mengirim prompt ke Gemini. API key hanya digunakan di server."""
    if not GEMINI_API_KEY:
        return None, "API key belum diatur. Jawaban berikut adalah contoh mode demo."

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent"
    )

    try:
        response = None
        for attempt in range(3):
            response = requests.post(
                url,
                params={"key": GEMINI_API_KEY},
                json={
                    "contents": [
                        {
                            "parts": [{"text": prompt}]
                        }
                    ],
                    "generationConfig": {
                        "temperature": 0.7,
                        "maxOutputTokens": 1200,
                    },
                },
                timeout=30,
            )

            if response.status_code not in (429, 503):
                break
            if attempt < 2:
                time.sleep(2 ** attempt)

        if response.status_code != 200:
            details = ""
            try:
                error = response.json().get("error", {})
                details = str(error.get("message", "")).strip()
            except ValueError:
                details = ""

            if response.status_code in (401, 403):
                reason = "API key tidak valid atau tidak memiliki akses ke model."
            elif response.status_code == 404:
                reason = f"Model '{GEMINI_MODEL}' tidak ditemukan atau tidak tersedia."
            elif response.status_code == 429:
                reason = "Kuota atau limit permintaan Gemini sudah tercapai."
            elif response.status_code == 503:
                reason = "Model Gemini sedang overload atau sangat ramai."
            else:
                reason = "Permintaan ke Gemini ditolak."

            notice = f"{reason} HTTP {response.status_code}. Jawaban berikut adalah contoh mode demo."
            if details:
                notice = f"{notice} Detail: {details}"
            return None, notice

        data = response.json()
        candidates = data.get("candidates", [])
        if not candidates:
            return None, "Gemini belum memberikan jawaban. Menampilkan mode demo."

        parts = candidates[0].get("content", {}).get("parts", [])
        answer = "\n".join(
            part.get("text", "") for part in parts if part.get("text")
        ).strip()

        if not answer:
            return None, "Jawaban Gemini kosong. Menampilkan mode demo."

        return answer, None

    except requests.Timeout:
        return None, (
            "Waktu tunggu Gemini habis. Layanannya mungkin sedang lambat atau "
            "overload; coba lagi beberapa menit. Jawaban berikut adalah contoh mode demo."
        )
    except requests.ConnectionError:
        return None, (
            "Koneksi ke Gemini gagal. Periksa koneksi internet atau coba lagi nanti. "
            "Jawaban berikut adalah contoh mode demo."
        )
    except requests.RequestException:
        return None, (
            "Terjadi gangguan saat menghubungi Gemini. Coba lagi nanti. "
            "Jawaban berikut adalah contoh mode demo."
        )


@app.get("/")
def index():
    return render_template("index.html")


@app.post("/api/chat")
def chat():
    data = request.get_json(silent=True) or {}
    message = str(data.get("message", "")).strip()

    if not message:
        return jsonify({"error": "Pesan tidak boleh kosong."}), 400

    answer, notice = ask_gemini(
        "Kamu adalah Tara AI, asisten yang ramah dan membantu dalam bahasa "
        "Indonesia. Jawab dengan jelas dan mudah dipahami.\n\n"
        f"Pesan pengguna: {message}"
    )

    demo = answer is None
    if demo:
        answer = demo_answer("chat", message)

    return jsonify({"answer": answer, "demo": demo, "notice": notice})


@app.post("/api/translate")
def translate():
    data = request.get_json(silent=True) or {}
    text = str(data.get("text", "")).strip()
    direction = str(data.get("direction", "id-en")).strip()

    if not text:
        return jsonify({"error": "Teks yang akan diterjemahkan masih kosong."}), 400

    if direction == "en-id":
        instruction = (
            "Terjemahkan teks berikut dari bahasa Inggris ke bahasa Indonesia. "
            "Pertahankan makna dan nada aslinya. Berikan hanya hasil terjemahan."
        )
    else:
        instruction = (
            "Terjemahkan teks berikut dari bahasa Indonesia ke bahasa Inggris. "
            "Pertahankan makna dan nada aslinya. Berikan hanya hasil terjemahan."
        )

    answer, notice = ask_gemini(f"{instruction}\n\nTeks:\n{text}")
    demo = answer is None

    if demo:
        answer = demo_answer("translate", text)

    return jsonify({"answer": answer, "demo": demo, "notice": notice})


@app.post("/api/generate")
def generate():
    data = request.get_json(silent=True) or {}
    prompt = str(data.get("prompt", "")).strip()

    if not prompt:
        return jsonify({"error": "Jelaskan teks yang ingin dibuat."}), 400

    answer, notice = ask_gemini(
        "Buat teks sesuai permintaan pengguna. Gunakan bahasa Indonesia "
        "kecuali pengguna meminta bahasa lain. Rapikan format agar mudah dibaca.\n\n"
        f"Permintaan: {prompt}"
    )
    demo = answer is None

    if demo:
        answer = demo_answer("generate", prompt)

    return jsonify({"answer": answer, "demo": demo, "notice": notice})


@app.post("/api/study")
def study():
    data = request.get_json(silent=True) or {}
    question = str(data.get("question", "")).strip()

    if not question:
        return jsonify({"error": "Masukkan topik atau pertanyaan yang ingin dipelajari."}), 400

    answer, notice = ask_gemini(
        "Kamu adalah tutor belajar yang sabar. Jelaskan dalam bahasa Indonesia "
        "dengan langkah-langkah sederhana dan contoh jika sesuai.\n\n"
        f"Topik atau pertanyaan: {question}"
    )
    demo = answer is None

    if demo:
        answer = demo_answer("study", question)

    return jsonify({"answer": answer, "demo": demo, "notice": notice})


if __name__ == "__main__":
    # Jalankan server lokal, lalu buka http://127.0.0.1:5000
    app.run(debug=True)