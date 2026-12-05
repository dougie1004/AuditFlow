//! Explicit, UUID-scoped storage isolation for validating the shipping executable.
pub fn parse_test_profile(args: &[String]) -> Result<Option<uuid::Uuid>, String> {
    let mut profile = None;
    let mut args = args.iter();
    while let Some(arg) = args.next() {
        if arg == "--test-profile" {
            if profile.is_some() { return Err("시험 프로필 옵션은 한 번만 지정해 주세요.".into()); }
            let value = args.next().ok_or("--test-profile 뒤에 시험 UUID가 필요합니다.")?;
            profile = Some(uuid::Uuid::parse_str(value).map_err(|_| "올바른 시험 UUID를 지정해 주세요.")?);
        } else if arg.starts_with("--test-profile") {
            return Err("시험 옵션 형식: --test-profile <UUID>".into());
        }
    }
    Ok(profile)
}
#[cfg(test)]
mod tests {
    use super::*;
    fn args(a: &[&str]) -> Vec<String> { a.iter().map(|s| s.to_string()).collect() }
    #[test] fn ordinary_launch_keeps_operating_profile() { assert_eq!(parse_test_profile(&[]).unwrap(), None); }
    #[test] fn valid_profile_is_explicit_and_repeatable() {
        let id = "a0000000-0000-4000-8000-000000000001";
        assert_eq!(parse_test_profile(&args(&["--test-profile",id])).unwrap().unwrap().to_string(),id);
    }
    #[test] fn invalid_profile_fails_closed() {
        for a in [args(&["--test-profile"]),args(&["--test-profile","com.auditflow.app"]),args(&["--test-profile","../operating"]),args(&["--test-profile=bad"]),args(&["--test-profile","a0000000-0000-4000-8000-000000000001","--test-profile","a0000000-0000-4000-8000-000000000002"])] {
            assert!(parse_test_profile(&a).is_err());
        }
    }
}
