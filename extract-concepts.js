// دالة وسيطة (Netlify Function) — تُخفي مفتاح API عن العميل تماماً.
// هذا الملف يُنفَّذ على خادم Netlify فقط، ولا يصل أبداً لمتصفح المستخدم.
// المسار الافتراضي: /.netlify/functions/extract-concepts

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let text = '';
  try {
    const body = await req.json();
    text = String(body.text || '').slice(0, 2000); // حد أقصى لطول النص المُرسل (تحكّم بالتكلفة)
  } catch {
    return new Response(JSON.stringify({ error: 'bad_request' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (!text.trim()) {
    return new Response(JSON.stringify({ concepts: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'not_configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const prompt = `استخرج 5 إلى 6 مفاهيم أساسية من النص التالي. كل مفهوم كلمة واحدة أو كلمتين كحد أقصى بالعربية الفصحى. أعد فقط مصفوفة JSON من نصوص، بلا أي شرح أو Markdown أو أي نص إضافي حولها. الصيغة المطلوبة تماماً:
["مفهوم أول","مفهوم ثانٍ","مفهوم ثالث"]

النص:
"""${text}"""`;

  try {
    const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001', // نموذج سريع ومنخفض التكلفة، مناسب لمهمة استخراج بسيطة
        max_tokens: 200,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    if (!aiRes.ok) {
      return new Response(JSON.stringify({ error: 'upstream_error' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const data = await aiRes.json();
    const raw = (data.content || []).map(b => b.text || '').join('').trim();

    let concepts;
    try {
      concepts = JSON.parse(raw);
    } catch {
      const match = raw.match(/\[[\s\S]*\]/);
      concepts = match ? JSON.parse(match[0]) : null;
    }

    if (!Array.isArray(concepts)) {
      return new Response(JSON.stringify({ error: 'invalid_format' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ concepts }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'server_error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
