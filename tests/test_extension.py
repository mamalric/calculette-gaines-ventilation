"""L'extension à double-cliquer est à jour et son serveur répond depuis l'archive extraite, seul.
    python tests/test_extension.py"""
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import zipfile

RACINE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "outils"))
from faire_extension import SORTIE, archive, contenu  # noqa: E402

assert SORTIE.exists() and contenu(SORTIE.read_bytes()) == contenu(archive()), \
    "extension périmée : lancer python outils/faire_extension.py"


def demande(serveur, numero, methode, params):
    serveur.stdin.write(json.dumps({"jsonrpc": "2.0", "id": numero, "method": methode, "params": params}) + "\n")
    serveur.stdin.flush()
    while True:
        reponse = json.loads(serveur.stdout.readline())
        if reponse.get("id") == numero:
            assert "error" not in reponse, reponse["error"]
            return reponse["result"]


with tempfile.TemporaryDirectory() as dossier:
    with zipfile.ZipFile(SORTIE) as z:
        z.extractall(dossier)
    manifeste = json.loads((pathlib.Path(dossier) / "manifest.json").read_text(encoding="utf-8"))
    args = [a.replace("${__dirname}", dossier) for a in manifeste["server"]["mcp_config"]["args"]]
    serveur = subprocess.Popen(["node", *args], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                               text=True, encoding="utf-8", cwd=dossier, env={**os.environ, "B27_PONT_PORT": "0"})
    try:
        demande(serveur, 1, "initialize", {"protocolVersion": "2025-11-25", "capabilities": {},
                                          "clientInfo": {"name": "test", "version": "1"}})
        noms = [o["name"] for o in demande(serveur, 2, "tools/list", {})["tools"]]
        assert "gaines_calculer" in noms and "gaines_exemple" in noms, noms
        exemple = demande(serveur, 3, "tools/call", {"name": "gaines_exemple", "arguments": {}})
        assert not exemple.get("isError"), exemple
        donnees = exemple.get("structuredContent") or json.loads(exemple["content"][0]["text"])
        calcul = demande(serveur, 4, "tools/call", {"name": "gaines_calculer",
                                                   "arguments": {"reseau": donnees.get("reseau", donnees)}})
        assert not calcul.get("isError"), calcul["content"][0]["text"][:400]
    finally:
        serveur.kill()
print(f"extension à jour, {len(noms)} outils, calcul de l'exemple réussi")
