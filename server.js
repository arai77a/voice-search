import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import kuromoji from "kuromoji";
import { spawn } from "child_process";
import stringSimilarity from "string-similarity";

import { fileURLToPath } from "url";

// ESモジュール用 __dirname の代替
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


const app = express();
const router = express.Router();
const PORT = process.env.PORT || 3000;

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => {
    cb(null, file.originalname); // 元の名前+拡張子で保存
  }
});

const upload = multer({ storage: storage });


app.use("/output", express.static("outputs"));



app.use(express.json());

const adminUser = 'admin';
const adminPass = '1234';

let loggedOut = false;

function basicAuth(req, res, next) {
  if (loggedOut) {
    loggedOut = false; // 一度だけ適用
    res.setHeader('WWW-Authenticate', 'Basic realm="admin"');
    return res.status(401).send('再認証が必要です');
  }

  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.setHeader('WWW-Authenticate', 'Basic realm="admin"');
    return res.status(401).send('認証が必要です');
  }

  const [scheme, encoded] = authHeader.split(' ');
  const decoded = Buffer.from(encoded, 'base64').toString();
  const [user, pass] = decoded.split(':');

  if (user === adminUser && pass === adminPass) {
    return next();
  } else {
    res.setHeader('WWW-Authenticate', 'Basic realm="admin"');
    return res.status(401).send('認証失敗');
  }
}

// ログアウト用
app.get('/yk/logout', (req, res) => {
  loggedOut = true;
  res.redirect('/yk/');
});


// すべてのルートに適用（必要な場合のみも可）
app.use(basicAuth);

// 静的ファイルを `/yk` 配下に設定（public/index.html → /yk/index.html）
app.use('/yk', express.static(path.join(__dirname, 'public')));

// 初期読み込み（初期だけ使用、最新状態は常にファイル読み込み）
const rawData = fs.readFileSync('drugs.json', 'utf-8');
const drugsData = JSON.parse(rawData);
const drugs = drugsData.map(d => ({
  ...d,
  id: d.id || null
}));

console.log('JSON読み込み完了');

let tokenizer;

kuromoji.builder({ dicPath: "node_modules/kuromoji/dict" }).build((err, tk) => {
  if (err) throw err;
  tokenizer = tk;
  console.log("Tokenizer ready");

  drugs.forEach(d => {
    d.reading = getReading(d.name);
  });
});

function getReading(text) {
  if (!tokenizer) return text;
  const tokens = tokenizer.tokenize(text);
  return tokens.map(t => t.reading || t.surface_form).join('');
}

function hiraToKana(str) {
  return str.replace(/[\u3041-\u3096]/g, ch =>
    String.fromCharCode(ch.charCodeAt(0) + 0x60)
  );
}

function normalizeJapanese(str) {
  return hiraToKana(str).toUpperCase();
}

// ==================== ルーティング ====================

// /yk/search
router.get('/search', (req, res) => {
  const q = req.query.q || '';
  if (!q.trim()) return res.json([]); // 空文字なら空配列

  fs.readFile('drugs.json', 'utf-8', (err, rawData) => {
    if (err) return res.status(500).send('薬剤データ読込失敗');

    const drugsData = JSON.parse(rawData);
    const drugs = drugsData.map(d => ({ ...d, id: d.id || 0 }));

    fs.readFile('adddrugs.json', 'utf-8', (err2, addedData) => {
      let addedDrugs = [];
      if (!err2 && addedData) addedDrugs = JSON.parse(addedData);

      const combined = drugs.concat(addedDrugs);
      const searchTerm = normalizeJapanese(getReading(q));

      // 候補作成
      const candidates = combined.map(d => {
        const drugName = normalizeJapanese(d.reading || getReading(d.name));
        const exactMatch = drugName === searchTerm;
        const first4Match = drugName.slice(0, 4) === searchTerm.slice(0, 4);
        const partialMatch = drugName.includes(searchTerm);

        return { ...d, exactMatch, first4Match, partialMatch };
      }).filter(d => d.exactMatch || d.first4Match || d.partialMatch);

      // ソート：完全一致 > 先頭4文字一致 > 部分一致 > ID順
      candidates.sort((a, b) => {
        if (a.exactMatch && !b.exactMatch) return -1;
        if (!a.exactMatch && b.exactMatch) return 1;

        if (a.first4Match && !b.first4Match) return -1;
        if (!a.first4Match && b.first4Match) return 1;

        return (a.id || 0) - (b.id || 0);
      });

      res.json(candidates);
    });
  });
});


// /yk/api/drug/:name
router.get('/api/drug', (req, res) => {
  const name = req.query.name; // ここは自動でデコードされる

  if (!name) return res.status(400).send('薬剤名が指定されていません');

  const files = ['drugs.json', 'adddrugs.json'].map(file => path.join(__dirname, file));

  Promise.all(files.map(file => fs.promises.readFile(file, 'utf8')))
    .then(([data1, data2]) => {
      const allDrugs = [...JSON.parse(data1), ...JSON.parse(data2)];
      const drug = allDrugs.find(d => d.name === name);
      if (!drug) return res.status(404).send('薬剤が見つかりません');
      res.json(drug);
    })
    .catch(err => {
      console.error(err);
      res.status(500).send('読込エラー');
    });
});

// /yk/custom/edit
router.post('/custom/edit', (req, res) => {
  const { originalName, updatedDrug } = req.body;
  const files = ['drugs.json', 'adddrugs.json'].map(file => path.join(__dirname, file));

  Promise.all(files.map(file => fs.promises.readFile(file, 'utf8')))
    .then(([data1, data2]) => {
      const drugsList = [JSON.parse(data1), JSON.parse(data2)];

      for (let i = 0; i < drugsList.length; i++) {
        const drugs = drugsList[i];
        const index = drugs.findIndex(d => d.name === originalName);
        if (index !== -1) {
          drugs[index] = updatedDrug;
          const filePath = files[i];
          return fs.promises.writeFile(filePath, JSON.stringify(drugs, null, 2), 'utf8')
            .then(() => res.send('OK'));
        }
      }

      res.status(404).send('薬剤が見つかりません');
    })
    .catch(err => {
      console.error(err);
      res.status(500).send('処理エラー');
    });
});

// /yk/custom/add
router.post('/custom/add', (req, res) => {
  const newDrug = req.body;
  const filePath = path.join(__dirname, 'adddrugs.json');
  
  fs.readFile(filePath, 'utf8', (err, data) => {
    let json = [];
    if (!err && data) {
      json = JSON.parse(data);
    }
    json.push(newDrug);

    fs.writeFile(filePath, JSON.stringify(json, null, 2), (err) => {
      if (err) return res.status(500).send('保存に失敗しました');
      res.send('OK');
    });
  });
});

// /yk/test
router.get('/test', (req, res) => {
  res.json(drugs.slice(0, 5));
});

// /yk/results
router.use("/results", express.static("results"));

// /yk/predict
/** 
router.post("/predict", upload.single("image"), (req, res) => {
  if (!req.file) return res.json({ success: false, error: "画像未アップロード" });

  const imagePath = path.resolve(req.file.path);

  const pythonProcess = spawn("python3", ["predict.py", imagePath]);

  let resultData = "";
  pythonProcess.stdout.on("data", (data) => (resultData += data.toString()));
  pythonProcess.stderr.on("data", (data) => console.error("Python error:", data.toString()));

  pythonProcess.on("close", () => {

    try {
      const result = JSON.parse(resultData);
      res.json(result);
    } catch (err) {
      res.json({ success: false, error: "python 実行エラー" });
    }
  });
}); 
*/

router.post("/predict", upload.single("image"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: "No image uploaded" });
  }

  const imagePath = req.file.path; // これが実際の画像ファイルパス

  const python = spawn("/Users/arai/Desktop/voice serach/venv/bin/python", ["predict.py", imagePath]);

  let outputData = ""; // Python stdout を蓄積

  python.stdout.on("data", (chunk) => {
    outputData += chunk.toString();
  });

  python.stderr.on("data", (data) => {
    console.error("Python error:", data.toString());
  });

  python.on("close", () => {
    try {
      const result = JSON.parse(outputData.trim());
      const outputImagePath = result.imageUrl; // Python側の出力パス

      // クライアントから見えるURLに変換
      const url = "/outputs/" + path.basename(outputImagePath);

      return res.json(result);
    } catch (error) {
      console.error("JSON parse error:", error, "DATA:", outputData);
      return res.status(500).json({ success: false, error: "Invalid JSON from Python" });
    }
  });
});


// ルーターを `/yk` にマウント
app.use('/yk', router);

// サーバ起動
app.listen(PORT, () => {
  console.log(`http://localhost:${PORT}/yk で起動中`);
});
