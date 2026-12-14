"""Fabrique pilotage-calculette-gaines.mcpb, l'extension à double-cliquer pour l'application Claude.

C'est une archive ZIP : le serveur MCP local (src/mcp_serveur.js), les modules qu'il charge et un manifeste
(format MCPB 0.3). L'application Claude fournit Node.js : l'utilisateur n'installe rien d'autre.
À relancer après toute modification d'un de ces fichiers (tests/test_extension.py le rappelle) :
    python outils/faire_extension.py
L'utilisateur qui a déjà l'extension réinstalle le fichier pour recevoir la nouvelle version."""
import io
import json
import pathlib
import zipfile

RACINE = pathlib.Path(__file__).resolve().parent.parent
SORTIE = RACINE / "pilotage-calculette-gaines.mcpb"
VERSION = "13.0.0"
MODULES = ["mcp_serveur.js", "api_ia.js", "pilotage_ia.js", "aeraulique.js", "donnees.js",
           "singularites.js", "catalogue.js", "pieces3d.js", "trace.js", "cta.js"]

MANIFESTE = {
    "manifest_version": "0.3",
    "name": "calculette-gaines-ventilation",
    "display_name": "Calculette Gaines de ventilation",
    "version": VERSION,
    "description": "Permet à Claude de lire et de modifier le réseau affiché dans la calculette Gaines de ventilation B27.",
    "author": {"name": "B27"},
    "server": {
        "type": "node",
        "entry_point": "src/mcp_serveur.js",
        "mcp_config": {"command": "node", "args": ["${__dirname}/src/mcp_serveur.js"], "env": {}},
    },
}


def archive():
    """Contenu de l'extension, identique d'une fabrication à l'autre (dates et fins de ligne fixées)."""
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w") as z:
        def ajoute(nom, octets):
            entree = zipfile.ZipInfo(nom, date_time=(2026, 1, 1, 0, 0, 0))
            entree.compress_type = zipfile.ZIP_DEFLATED
            entree.external_attr = 0o644 << 16
            z.writestr(entree, octets)

        ajoute("manifest.json", json.dumps(MANIFESTE, ensure_ascii=False, indent=2).encode("utf-8"))
        for nom in MODULES:
            ajoute("src/" + nom, (RACINE / "src" / nom).read_bytes().replace(b"\r\n", b"\n"))
    return tampon.getvalue()


def contenu(octets):
    with zipfile.ZipFile(io.BytesIO(octets)) as z:
        return {n: z.read(n) for n in z.namelist()}


if __name__ == "__main__":
    SORTIE.write_bytes(archive())
    print(f"{SORTIE.name} : {len(MODULES)} modules, {SORTIE.stat().st_size // 1024} ko")
