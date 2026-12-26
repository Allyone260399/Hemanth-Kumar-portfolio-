import Foundation
import Photos
import Capacitor

/// Adds a picture that the app wrote to its cache to the photo library. Asks only for permission to add
/// photos, so the app can never look through the library.
@objc(GallerySaverPlugin)
public class GallerySaverPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GallerySaverPlugin"
    public let jsName = "GallerySaver"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise)
    ]

    @objc func save(_ call: CAPPluginCall) {
        guard let path = call.getString("path"),
              let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
            call.reject("The file to save was not found")
            return
        }
        // Only files from the app's own cache may be copied out.
        let file = (path.hasPrefix("file:") ? URL(string: path) : URL(fileURLWithPath: path))?.standardizedFileURL.resolvingSymlinksInPath()
        let root = cache.standardizedFileURL.resolvingSymlinksInPath().path + "/"
        guard let file, file.path.hasPrefix(root), FileManager.default.fileExists(atPath: file.path) else {
            call.reject("The file to save was not found")
            return
        }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                call.reject("Greycard may not add photos. Allow it in Settings, Apps, Greycard, Photos.", "PERMISSION_DENIED")
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetCreationRequest.forAsset().addResource(with: .photo, fileURL: file, options: nil)
            }, completionHandler: { done, error in
                try? FileManager.default.removeItem(at: file)
                if done {
                    call.resolve(["folder": "Photos"])
                } else {
                    call.reject("Could not save to Photos: \(error?.localizedDescription ?? "unknown error")")
                }
            })
        }
    }
}
