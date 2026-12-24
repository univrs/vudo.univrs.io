//! Generates signed-package fixtures for the vudo.univrs.io /play verifier
//! (tests/play-verify/fixtures/). Not built by CI. To regenerate:
//!   mkdir -p /tmp/fx/src && git -C <univrs-vudo> archive 9f229ed | tar -x -C /tmp/fx/src
//!   cp -r tests/play-verify/fixtures-gen /tmp/fx/helper && cd /tmp/fx/helper
//!   cargo run -- <cube.wasm> <site>/tests/play-verify/fixtures <principle_zero.wasm> <principle_one.wasm>
//! cube.wasm is the one inside fixtures/world-cube.package.json (sha256 4756eb70…);
//! the principle wasm is univrs/vudo#55 demos/principle-*/vendor/ at 5057b08.
//! The output is deterministic (fixed key seed [7; 32]).
//! Mirrors vudo_cli::node::SignedPackage::sign (univrs/vudo main) exactly:
//! manifest.sign(content_hash), wasm_signature = sign(SHA-256(wasm)),
//! package bytes = serde_json::to_vec_pretty({manifest, wasm, wasm_signature}).
use base64::Engine as _;
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use spirit_runtime::manifest::{Capability, Manifest, ManifestBuilder, Presentation, Resources, WorldSection};
use spirit_runtime::{PricingModel, SemVer, SigningKey};
use std::path::PathBuf;

#[derive(Serialize)]
struct SignedPackage {
    manifest: Manifest,
    wasm: String,
    wasm_signature: String,
}

fn key(seed: u8) -> SigningKey {
    SigningKey::from_bytes(&[seed; 32]).unwrap()
}

fn sign(mut m: Manifest, wasm: &[u8], k: &SigningKey) -> Vec<u8> {
    assert_eq!(m.author, k.verifying_key().to_hex());
    m.signature = None;
    let ed = ed25519_dalek::SigningKey::from_bytes(&k.to_bytes());
    m.signature = Some(m.sign(&ed).unwrap());
    m.verify().unwrap();
    let p = SignedPackage {
        manifest: m,
        wasm: base64::engine::general_purpose::STANDARD.encode(wasm),
        wasm_signature: k.sign_prehashed(wasm).to_hex(),
    };
    serde_json::to_vec_pretty(&p).unwrap()
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let cube_wasm = std::fs::read(&args[1]).expect("cube.wasm path");
    let out = PathBuf::from(&args[2]);
    std::fs::create_dir_all(&out).unwrap();
    let tiny_wasm: Vec<u8> = b"\0asm\x01\0\0\0".to_vec();
    let k = key(7);
    let author = k.verifying_key().to_hex();

    let mut index = Vec::new();
    let mut emit = |file: &str, m: Manifest, wasm: &[u8], note: &str| {
        let bytes = sign(m.clone(), wasm, &k);
        std::fs::write(out.join(file), &bytes).unwrap();
        index.push(json!({
            "file": file,
            "note": note,
            "package_sha256": hex::encode(Sha256::digest(&bytes)),
            "content_hash": hex::encode(m.content_hash()),
            "content_hash_kind": if m.abi.is_some() || m.pricing.is_some() || m.world.is_some() || m.presentation.is_some() { "v2" } else { "legacy" },
            "wasm_sha256": hex::encode(Sha256::digest(wasm)),
            "name": format!("{}/{}@{}", m.author.to_ascii_lowercase(), m.name, m.version),
            "abi": m.abi,
        }));
    };

    // 1. Legacy one-shot manifest (pre-RFC 0004 preimage), Debug-formatted
    //    capabilities and resources, cpu_hint in Rust's exponential form.
    let legacy = ManifestBuilder::new("hello-legacy", SemVer::new(0, 3, 1), author.clone())
        .description("A legacy one-shot Spirit")
        .license("MIT")
        .capability(Capability::SensorTime)
        .capability(Capability::ActuatorLog)
        .build();
    let mut legacy = legacy;
    legacy.resources = Some(Resources { memory_bytes: Some(16 << 20), fuel: Some(1_000_000), cpu_hint: Some(0.00001) });
    emit("legacy.package.json", legacy, &tiny_wasm, "legacy content hash; abi absent (not a world Spirit)");

    // 2. v2 world manifest: the vendored DOL cube with pricing + presentation.
    let mut world = ManifestBuilder::new("cube", SemVer::new(0, 1, 0), author.clone())
        .description("The DOL cube Spirit (RFC 0003 P4)")
        .license("MIT")
        .repository("https://github.com/univrs/dol")
        .abi("vudo_world_v1")
        .capability(Capability::WorldTime)
        .capability(Capability::WorldInput)
        .capability(Capability::WorldRender)
        .world(WorldSection { exports: vec!["init".into(), "tick".into(), "frame".into()], fixed_hz: 60 })
        .presentation(Presentation {
            summary: Some("A cube that ticks at 60 Hz and moves on WASD".into()),
            tags: vec!["presentation".into(), "input".into(), "webgpu".into()],
            thumbnail: Some("/demos/cube/thumb.webp".into()),
        })
        .pricing(PricingModel {
            base_cost: 10,
            per_fuel_cost: 1,
            per_memory_byte_cost: 0,
            per_storage_read_cost: 2,
            per_storage_write_cost: 3,
            per_network_op_cost: 4,
            min_balance: u64::MAX,
        })
        .build();
    world.resources = Some(Resources { memory_bytes: Some(9_007_199_254_740_993), fuel: None, cpu_hint: Some(0.25) });
    emit("world-cube.package.json", world, &cube_wasm, "v2 content hash: abi, world, presentation, pricing (u64::MAX), memory_bytes > 2^53");

    // 3. The principle rooms (univrs/vudo#55, DOL 0.9.0 with rule checks), with
    //    the manifest.toml of each room but the fixture key as author. Optional
    //    args 3 and 4: principle_zero.wasm and principle_one.wasm.
    let rooms = [
        ("principle_zero", "A room for Principle 0: one object that is a thing from the front and that thing over time from the side", "The only constant is natural change: turn the room and see it"),
        ("principle_one", "A room for Principle 1: sixty-four lights on the Lorenz attractor, one form that holds while everything in it changes", "A form holds while everything in it changes"),
    ];
    for ((name, description, summary), path) in rooms.iter().zip(args.iter().skip(3)) {
        let wasm = std::fs::read(path).expect("principle wasm path");
        let mut m = ManifestBuilder::new(*name, SemVer::new(0, 1, 0), author.clone())
            .description(*description)
            .abi("vudo_world_v1")
            .capability(Capability::WorldTime)
            .capability(Capability::WorldInput)
            .capability(Capability::WorldRender)
            .world(WorldSection {
                exports: ["init", "tick", "frame", "state_hash_ptr", "world_tick"].map(String::from).to_vec(),
                fixed_hz: 60,
            })
            .presentation(Presentation {
                summary: Some((*summary).into()),
                tags: ["world", "dol", "principle", "design"].map(String::from).to_vec(),
                thumbnail: None,
            })
            .build();
        m.resources = Some(Resources { memory_bytes: None, fuel: Some(50_000_000), cpu_hint: None });
        let file = format!("world-{}.package.json", name.replace('_', "-"));
        emit(&file, m, &wasm, "world with dol_rule.* exports: needs host_rule_check");
    }

    std::fs::write(out.join("packages.json"), serde_json::to_vec_pretty(&index).unwrap()).unwrap();

    // Content-hash vectors (unsigned): edge cases of both encodings.
    let base = || Manifest::new("v", SemVer::new(1, 2, 3), author.clone());
    let mut vecs: Vec<(String, Manifest)> = Vec::new();
    vecs.push(("legacy minimal".into(), base()));
    let mut m = base(); m.description = Some(String::new()); vecs.push(("legacy empty description".into(), m));
    let mut m = base(); m.version = "1.0.0-beta.2+build.7".parse::<SemVer>().unwrap(); m.description = Some("ünïcødé ✓ \"quoted\"\n".into()); vecs.push(("legacy prerelease+build, unicode".into(), m));
    let mut m = base(); m.capabilities = Capability::all()[..15].to_vec(); vecs.push(("legacy all legacy caps".into(), m));
    for (i, c) in [1.0f64, 0.5, 0.0001, 0.00001, 1e16, 9999999999999998.0, 123456.789, 0.1 + 0.2, 0.0, 1.5e-7, 2.5e20].into_iter().enumerate() {
        let mut m = base(); m.resources = Some(Resources { memory_bytes: None, fuel: Some(u64::MAX), cpu_hint: Some(c) });
        vecs.push((format!("legacy cpu_hint #{i} {c:?}"), m));
    }
    let mut m = base(); m.resources = Some(Resources::default()); vecs.push(("legacy empty resources".into(), m));
    let mut m = base(); m.license = Some("MIT".into()); m.repository = Some("x".into()); vecs.push(("legacy unsigned license/repository".into(), m));
    let mut m = base(); m.abi = Some("vudo".into()); vecs.push(("v2 abi vudo only".into(), m));
    let mut m = base(); m.pricing = Some(PricingModel::default()); vecs.push(("v2 default pricing only".into(), m));
    let mut m = base(); m.presentation = Some(Presentation::default()); vecs.push(("v2 empty presentation".into(), m));
    let mut m = base(); m.world = Some(WorldSection { exports: vec![], fixed_hz: 30 }); m.capabilities = Capability::all(); m.description = Some("d".into());
    m.resources = Some(Resources { memory_bytes: Some(1), fuel: None, cpu_hint: Some(0.1 + 0.2) }); vecs.push(("v2 world all caps resources".into(), m));
    let mut m = base(); m.abi = Some("vudo_world_v1".into()); m.presentation = Some(Presentation { summary: None, tags: vec!["a".into(), "".into()], thumbnail: Some("t.webp".into()) }); vecs.push(("v2 presentation tags".into(), m));
    let vectors: Vec<Value> = vecs.into_iter().map(|(name, m)| json!({
        "name": name,
        "manifest_json": serde_json::to_string(&m).unwrap(),
        "content_hash": hex::encode(m.content_hash()),
    })).collect();
    // Hand-written JSON through serde (Manifest::from_json): defaults,
    // nulls and absent keys, plus inputs serde must reject.
    let a = author.clone();
    let raw: Vec<String> = vec![
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}","pricing":{{"per_network_op_cost":7}}}}"#),
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}","pricing":null,"resources":null,"abi":null,"world":null,"presentation":null}}"#),
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0,"prerelease":"rc.1"}},"author":"{a}","resources":{{"cpu_hint":1}}}}"#),
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}","world":{{"fixed_hz":60}},"presentation":{{}},"unknown_field":[1,2,{{"x":null}}]}}"#),
        format!(r#"{{"name":"é😀","version":{{"major":4294967295,"minor":0,"patch":0}},"author":"{a}","description":"tab\there","capabilities":["world_render","sensor_time"]}}"#),
    ];
    let rejected: Vec<String> = vec![
        format!(r#"{{"name":"p","name":"q","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}"}}"#),
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}","capabilities":null}}"#),
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}","capabilities":["teleport"]}}"#),
        format!(r#"{{"name":"p","version":{{"major":1.0,"minor":0,"patch":0}},"author":"{a}"}}"#),
        format!(r#"{{"name":"p","version":{{"major":4294967296,"minor":0,"patch":0}},"author":"{a}"}}"#),
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}","world":{{"exports":[]}}}}"#),
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}","pricing":{{"base_cost":-1}}}}"#),
        format!(r#"{{"name":"\ud800","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}"}}"#),
        format!(r#"{{"name":"p","version":{{"major":1,"minor":0,"patch":0}},"author":"{a}",}}"#),
    ];
    let json_vectors: Vec<Value> = raw.iter().map(|j| {
        let m = Manifest::from_json(j).expect("serde accepts");
        json!({"manifest_json": j, "content_hash": hex::encode(m.content_hash())})
    }).collect();
    for j in &rejected {
        assert!(Manifest::from_json(j).is_err(), "serde should reject {j}");
    }
    std::fs::write(out.join("serde-vectors.json"), serde_json::to_vec_pretty(&json!({"accepted": json_vectors, "rejected": rejected})).unwrap()).unwrap();
    std::fs::write(out.join("content-hash-vectors.json"), serde_json::to_vec_pretty(&vectors).unwrap()).unwrap();
    println!("wrote fixtures to {}", out.display());
}
