//! Exposes the resolved version of the `dol` crate (metadol) as the
//! `DOL_VERSION` compile-time env var. metadol exports no version
//! constant, so the version is read from this crate's Cargo.lock, which pins
//! a univrs/dol git revision (the rev itself is in build-info.json).

use std::{env, fs, path::Path};

fn main() {
    let dir = env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR");
    let lock_path = Path::new(&dir).join("Cargo.lock");
    println!("cargo:rerun-if-changed={}", lock_path.display());
    println!("cargo:rerun-if-changed=build.rs");

    let lock = fs::read_to_string(&lock_path).expect("read Cargo.lock");
    let version = lock
        .split("[[package]]")
        .find(|pkg| pkg.lines().any(|l| l.trim() == "name = \"dol\""))
        .and_then(|pkg| {
            pkg.lines()
                .find_map(|l| l.trim().strip_prefix("version = \""))
                .map(|v| v.trim_end_matches('"').to_string())
        })
        .expect("Cargo.lock has no `dol` package");
    println!("cargo:rustc-env=DOL_VERSION={version}");
}
