// Release derlemesinde Windows'ta arkada boş bir konsol penceresi açılmasını engeller.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    turboweb_lib::run()
}
